<?php

namespace App\Http\Controllers;

require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../Services/FaceVerificationService.php';
require_once __DIR__ . '/../../Services/PwaSession.php';
require_once __DIR__ . '/FeaturePermissionController.php';

use Database;
use App\Services\PwaSession;
use PDO;
use Exception;

class ProfileController {
    
    public function getProfile($requestData) {
        $user_id = $requestData['user_id'] ?? null;
        if (!$user_id) {
            http_response_code(400);
            echo json_encode(['message' => 'User ID diperlukan']);
            return;
        }
        try {
            $pdo = Database::getConnection();

            // Ambil daftar kolom yang ada di tabel users secara dinamis agar aman jika ada migrasi yang belum dijalankan di produksi
            $userCols = [];
            try {
                $colsStmt = $pdo->query("DESCRIBE users");
                $userCols = $colsStmt ? $colsStmt->fetchAll(PDO::FETCH_COLUMN) : [];
            } catch (\Throwable $e) {}

            $hasFaceBase64     = in_array('face_photo_base64', $userCols);
            $hasFacePath       = in_array('face_photo_path', $userCols);
            $hasFaceVerifiedAt = in_array('face_verified_at', $userCols);
            $hasAvatarUpdated  = in_array('avatar_updated_at', $userCols);

            // Auto-tambahkan kolom face_photo_base64 jika belum ada
            if (!$hasFaceBase64) {
                try {
                    $pdo->exec("ALTER TABLE users ADD COLUMN face_photo_base64 LONGTEXT NULL DEFAULT NULL AFTER face_photo_path");
                    $hasFaceBase64 = true;
                } catch (\Throwable $e) {
                    // Abaikan jika tidak punya hak akses ALTER
                }
            }

            $selectParts = [
                'k.*',
                'u.id as user_id',
                'u.username',
                $hasAvatarUpdated  ? 'u.avatar_updated_at' : 'NULL as avatar_updated_at',
                $hasFaceVerifiedAt ? 'u.face_verified_at' : 'NULL as face_verified_at',
                $hasFacePath       ? 'u.face_photo_path' : 'NULL as face_photo_path',
                $hasFaceBase64     ? 'u.face_photo_base64' : 'NULL as face_photo_base64',
                'k.id as karyawan_id'
            ];

            // Combine data from users and karyawans
            $stmt = $pdo->prepare("
                SELECT " . implode(', ', $selectParts) . "
                FROM users u 
                LEFT JOIN karyawans k ON u.karyawan_id = k.id 
                WHERE u.id = ?
            ");
            $stmt->execute([$user_id]);
            $profile = $stmt->fetch();
            
            if ($profile) {
                $profile['user_id'] = (int)$user_id;
                // Setup avatar url
                $avatar_path = "/uploads/avatars/avatar_{$user_id}.jpg";
                $uploadBaseDir = defined('UPLOAD_BASE_DIR') ? UPLOAD_BASE_DIR : __DIR__ . '/../../..';
                if (file_exists($uploadBaseDir . $avatar_path)) {
                    $profile['avatar_url'] = $avatar_path . '?v=' . time();
                } else {
                    $profile['avatar_url'] = null;
                }

                // Setup face verification url & auto-restore dari database jika file fisik belum ada di disk
                $profile['is_face_verified'] = !empty($profile['face_verified_at']);
                $facePhotoPath = $profile['face_photo_path'] ?? null;
                $facePhotoBase64 = $profile['face_photo_base64'] ?? null;

                if ($facePhotoPath || !empty($facePhotoBase64)) {
                    $ltrimPath = ltrim($facePhotoPath ?? '', '/');
                    $localTarget = $uploadBaseDir . '/' . $ltrimPath;

                    // Jika file fisik belum ada tapi ada foto di database, simpan/pulihkan otomatis ke disk
                    if ($ltrimPath && !file_exists($localTarget) && !empty($facePhotoBase64)) {
                        $targetDir = dirname($localTarget);
                        if (!is_dir($targetDir)) {
                            @mkdir($targetDir, 0777, true);
                        }
                        $rawBinary = preg_replace('#^data:image/\w+;base64,#i', '', $facePhotoBase64);
                        @file_put_contents($localTarget, base64_decode($rawBinary));
                    }

                    if ($ltrimPath && file_exists($localTarget)) {
                        $profile['face_verification_url'] = '/' . $ltrimPath . '?v=' . rawurlencode((string) $profile['face_verified_at']);
                    } elseif ($ltrimPath && defined('AYPSIS_PUBLIC_DIR') && file_exists(AYPSIS_PUBLIC_DIR . '/' . $ltrimPath)) {
                        $profile['face_verification_url'] = '/' . $ltrimPath . '?v=' . rawurlencode((string) $profile['face_verified_at']);
                    } elseif (!empty($facePhotoBase64)) {
                        // Fallback gunakan data URL langsung dari DB
                        $profile['face_verification_url'] = $facePhotoBase64;
                    } else {
                        $profile['face_verification_url'] = null;
                    }
                } else {
                    $profile['face_verification_url'] = null;
                }
                // Registration and reference availability are different states. A missing
                // server file must not force an already registered user to register again.
                $profile['face_reference_available'] = !empty($profile['face_verification_url']);
                $profile['is_face_verified'] = !empty($profile['face_verified_at']);
                $profile['face_reference_error'] = $profile['is_face_verified'] && !$profile['face_reference_available']
                    ? 'Foto referensi wajah belum dapat diakses server. Hubungi IT/HRD untuk memulihkan foto.' : null;
                // Hapus data base64 mentah dari array respons JSON agar payload jaringan tetap ringan
                unset($profile['face_photo_base64']);

                // Check full day leave
                $profile['has_full_day_leave'] = false;
                $karyawanId = $profile['karyawan_id'] ?? null;

                if ($karyawanId) {
                    $today = date('Y-m-d');
                    
                    // Cek Izin Tidak Masuk / Sakit (Status Disetujui)
                    try {
                        $stmtLeave = $pdo->prepare("SELECT id FROM permohonan_izins WHERE karyawan_id = ? AND (jenis_izin = 'Tidak Masuk' OR jenis_izin = 'Sakit') AND LOWER(status) = 'disetujui' AND ? BETWEEN tanggal_mulai AND tanggal_selesai LIMIT 1");
                        $stmtLeave->execute([$karyawanId, $today]);
                        if ($stmtLeave->fetch()) {
                            $profile['has_full_day_leave'] = true;
                        }
                    } catch (\Throwable $e) {}
                    
                    // Cek Cuti (Status Disetujui/Approved)
                    try {
                        $stmtCutiLeave = $pdo->prepare("SELECT id FROM cutis WHERE karyawan_id = ? AND (LOWER(status) = 'approved' OR LOWER(status) = 'disetujui') AND ? BETWEEN tanggal_mulai AND tanggal_selesai LIMIT 1");
                        $stmtCutiLeave->execute([$karyawanId, $today]);
                        if ($stmtCutiLeave->fetch() && date('w', strtotime($today)) !== '0') {
                            $profile['has_full_day_leave'] = true;
                        }
                    } catch (\Throwable $e) {}
                    
                    // Fetch Saldo Cuti
                    $profile['total_cuti'] = 0;
                    $profile['cuti_terpakai'] = 0;
                    $profile['sisa_cuti'] = 0;
                    try {
                        $stmtCuti = $pdo->prepare("SELECT total_cuti, cuti_terpakai, sisa_cuti FROM saldo_cutis WHERE karyawan_id = ? ORDER BY tahun DESC LIMIT 1");
                        $stmtCuti->execute([$karyawanId]);
                        $saldoCuti = $stmtCuti->fetch(PDO::FETCH_ASSOC);
                        
                        if ($saldoCuti) {
                            $profile['total_cuti'] = (int)$saldoCuti['total_cuti'];
                            $profile['cuti_terpakai'] = (int)$saldoCuti['cuti_terpakai'];
                            $profile['sisa_cuti'] = (int)$saldoCuti['sisa_cuti'];
                        }
                    } catch (\Throwable $e) {}
                }
                
                // Check if supervisor
                $profile['is_supervisor'] = false;
                if ($karyawanId) {
                    try {
                        $nik = $profile['nik'] ?? '';
                        $nama = $profile['nama_lengkap'] ?? '';
                        $stmtSpv = $pdo->prepare("SELECT id FROM karyawans WHERE nik_supervisor = ? OR supervisor = ? LIMIT 1");
                        $stmtSpv->execute([$nik, $nama]);
                        if ($stmtSpv->fetch()) {
                            $profile['is_supervisor'] = true;
                        }
                    } catch (\Throwable $e) {}
                }
                
                // To ensure compatibility with frontend components that expect 'id' to be user_id or karyawan_id,
                // we will explicitly return id as user_id to fix IzinModal passing wrong user_id
                $profile['id'] = $profile['user_id'];

                $profile['kendaraan'] = [];
                $profile['kendaraan_error'] = false;
                $pekerjaan = strtoupper(preg_replace('/\s+/', ' ', trim($profile['pekerjaan'] ?? '')));
                if (in_array($pekerjaan, ['SUPIR TRUCK', 'SUPIR TRAILER'], true) && !empty($profile['karyawan_id'])) {
                    try {
                        $vehicles = $pdo->prepare('SELECT id, kode_no, nomor_polisi, merek, jenis, nickname
                            FROM mobils WHERE karyawan_id = ? ORDER BY nomor_polisi, kode_no, id');
                        $vehicles->execute([$profile['karyawan_id']]);
                        $profile['kendaraan'] = $vehicles->fetchAll(PDO::FETCH_ASSOC);
                    } catch (\Throwable $e) {
                        error_log('Profile vehicles: ' . $e->getMessage());
                        $profile['kendaraan_error'] = true;
                    }
                }

                // Sertakan feature permissions untuk user ini
                try {
                    $profile['feature_permissions'] = FeaturePermissionController::getPermissionsForUser($pdo, (int)$profile['user_id']);
                } catch (\Throwable $e) {
                    $profile['feature_permissions'] = [];
                }

                $response = ['data' => $profile];
                if (($requestData['include_tax_statuses'] ?? '') === '1') {
                    try {
                        $response['tax_statuses'] = $pdo->query(
                            'SELECT nama_status, keterangan FROM pajaks ORDER BY nama_status'
                        )->fetchAll(PDO::FETCH_ASSOC);
                    } catch (\PDOException $e) {
                        error_log('Profile tax statuses: ' . $e->getMessage());
                        $response['tax_statuses'] = [];
                    }
                }
                http_response_code(200);
                echo json_encode($response);
            } else {
                http_response_code(404);
                echo json_encode(['message' => 'User tidak ditemukan']);
            }
        } catch (\Throwable $e) {
            http_response_code(500);
            error_log('Database error in getProfile: ' . $e->getMessage());
            echo json_encode(['message' => 'Terjadi kesalahan pada server', 'error' => $e->getMessage()]);
        }
    }

    public function uploadAvatar($postData, $filesData) {
        $user_id = $postData['user_id'] ?? null;
        
        if (!$user_id || !isset($filesData['avatar'])) {
            http_response_code(400);
            echo json_encode(['message' => 'User ID dan file gambar diperlukan']);
            return;
        }

        try {
            $pdo = Database::getConnection();
            $stmt = $pdo->prepare("SELECT avatar_updated_at FROM users WHERE id = ?");
            $stmt->execute([$user_id]);
            $user = $stmt->fetch();

            if ($user && $user['avatar_updated_at']) {
                // Lock feature has been disabled
                // $lastUpdated = new \DateTime($user['avatar_updated_at']);
                // $now = new \DateTime();
                // $diff = $now->diff($lastUpdated);
                // if ($diff->days < 365 && $diff->y < 1) {
                //     $nextYear = clone $lastUpdated;
                //     $nextYear->modify('+1 year');
                //     http_response_code(403);
                //     echo json_encode([
                //         'message' => 'Foto profil telah dikunci dan baru dapat diubah kembali pada ' . $nextYear->format('d M Y')
                //     ]);
                //     return;
                // }
            }

            $upload_dir = UPLOAD_BASE_DIR . '/uploads/avatars/';
            if (!is_dir($upload_dir)) {
                mkdir($upload_dir, 0777, true);
            }
            
            $file = $filesData['avatar'];
            // Simple validation (can be expanded)
            $allowed_types = ['image/jpeg', 'image/png', 'image/jpg'];
            if (!in_array($file['type'], $allowed_types)) {
                http_response_code(400);
                echo json_encode(['message' => 'Format file tidak didukung']);
                return;
            }
            
            // Save image with user id pattern
            $filename = 'avatar_' . $user_id . '.jpg';
            $target_path = $upload_dir . $filename;
            
            if (move_uploaded_file($file['tmp_name'], $target_path)) {
                try {
                    $pdo = Database::getConnection();
                    $stmt = $pdo->prepare("UPDATE users SET avatar_updated_at = NOW() WHERE id = ?");
                    $stmt->execute([$user_id]);

                    echo json_encode([
                        'message' => 'Upload sukses', 
                        'avatar_url' => '/uploads/avatars/' . $filename . '?v=' . time()
                    ]);
                } catch (\PDOException $e) {
                    http_response_code(500);
                    echo json_encode(['message' => 'Gagal menyimpan ke database']);
                }
            } else {
                http_response_code(500);
                echo json_encode(['message' => 'Gagal menyimpan foto']);
            }
        } catch (\Exception $e) {
            http_response_code(500);
            echo json_encode(['message' => 'Terjadi kesalahan sistem']);
        }
    }

    public function deleteAvatar($data) {
        $user_id = $data['user_id'] ?? null;
        if (!$user_id) {
            http_response_code(400);
            echo json_encode(['message' => 'User ID diperlukan']);
            return;
        }

        $avatar_path = UPLOAD_BASE_DIR . "/uploads/avatars/avatar_{$user_id}.jpg";
        if (file_exists($avatar_path)) {
            unlink($avatar_path);
        }

        try {
            $pdo = Database::getConnection();
            $stmt = $pdo->prepare("UPDATE users SET avatar_updated_at = NULL WHERE id = ?");
            $stmt->execute([$user_id]);

            echo json_encode(['message' => 'Foto profil berhasil dihapus']);
        } catch (\PDOException $e) {
            http_response_code(500);
            echo json_encode(['message' => 'Gagal mengupdate database']);
        }
    }

    public function updateProfile($requestData) {
        try {
            $userId = PwaSession::userId();
            if (!$userId) {
                http_response_code(401);
                echo json_encode(['message' => 'Sesi login berakhir. Silakan masuk kembali.']);
                return;
            }
            if (!is_array($requestData)) {
                throw new \InvalidArgumentException('Data profil tidak valid.');
            }

            $fields = [
                'nama_lengkap' => 'Nama lengkap',
                'nama_panggilan' => 'Nama panggilan',
                'email' => 'Email',
                'no_hp' => 'No. HP / WhatsApp',
                'tempat_lahir' => 'Tempat lahir',
                'tanggal_lahir' => 'Tanggal lahir',
                'jenis_kelamin' => 'Jenis kelamin',
                'agama' => 'Agama',
                'status_perkawinan' => 'Status perkawinan',
                'status_pajak' => 'Status pajak',
                'alamat' => 'Alamat jalan',
                'rt_rw' => 'RT/RW',
                'kelurahan' => 'Kelurahan',
                'kecamatan' => 'Kecamatan',
                'kabupaten' => 'Kabupaten / Kota',
                'provinsi' => 'Provinsi',
                'kode_pos' => 'Kode pos',
                'alamat_lengkap' => 'Alamat lengkap',
            ];
            $options = [
                'jenis_kelamin' => ['L', 'P'],
                'agama' => ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Khonghucu'],
                'status_perkawinan' => ['Belum Kawin', 'Kawin', 'Cerai Hidup', 'Cerai Mati'],
            ];
            $updates = [];
            foreach (array_intersect_key($requestData, $fields) as $field => $input) {
                if ($input !== null && !is_string($input)) {
                    throw new \InvalidArgumentException($fields[$field] . ' tidak valid.');
                }
                $value = trim($input ?? '');
                if ($value === '' && in_array($field, ['nama_lengkap', 'nama_panggilan'], true)) {
                    throw new \InvalidArgumentException($fields[$field] . ' wajib diisi.');
                }
                if ($value !== '' && (
                    mb_strlen($value) > 255
                    || (isset($options[$field]) && !in_array($value, $options[$field], true))
                    || ($field === 'email' && !filter_var($value, FILTER_VALIDATE_EMAIL))
                )) {
                    throw new \InvalidArgumentException($fields[$field] . ' tidak valid.');
                }
                if ($field === 'tanggal_lahir' && $value !== '') {
                    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $parts)
                        || (int) $parts[1] < 1000
                        || !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
                        throw new \InvalidArgumentException('Tanggal lahir tidak valid.');
                    }
                }
                $updates[$field] = $value === '' ? null : $value;
            }

            $pdo = Database::getConnection();
            $stmt = $pdo->prepare('SELECT k.id FROM users u JOIN karyawans k ON k.id = u.karyawan_id WHERE u.id = ?');
            $stmt->execute([$userId]);
            $employeeId = $stmt->fetchColumn();
            if (!$employeeId) {
                http_response_code(404);
                echo json_encode(['message' => 'Data karyawan tidak ditemukan']);
                return;
            }

            if (isset($updates['status_pajak'])) {
                $stmt = $pdo->prepare('SELECT nama_status FROM pajaks WHERE nama_status = ? LIMIT 1');
                $stmt->execute([$updates['status_pajak']]);
                $taxStatus = $stmt->fetchColumn();
                if ($taxStatus === false) {
                    throw new \InvalidArgumentException('Pilih status pajak dari daftar.');
                }
                $updates['status_pajak'] = $taxStatus;
            }

            if ($updates) {
                $assignments = array_map(static fn ($field) => $field . ' = ?', array_keys($updates));
                $stmt = $pdo->prepare('UPDATE karyawans SET ' . implode(', ', $assignments) . ' WHERE id = ?');
                $stmt->execute([...array_values($updates), $employeeId]);
            }

            http_response_code(200);
            echo json_encode(['message' => 'Profil berhasil diperbarui']);
        } catch (\InvalidArgumentException $e) {
            http_response_code(422);
            echo json_encode(['message' => $e->getMessage()]);
        } catch (\PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
                http_response_code(409);
                echo json_encode(['message' => 'Email atau nama panggilan sudah digunakan.']);
                return;
            }
            http_response_code(500);
            error_log('Database error: ' . $e->getMessage());
            echo json_encode(['message' => 'Terjadi kesalahan pada server']);
        } catch (\RuntimeException $e) {
            http_response_code(500);
            error_log('Profile session error: ' . $e->getMessage());
            echo json_encode(['message' => 'Terjadi kesalahan pada server']);
        }
    }

    public function changePassword($requestData) {
        $user_id      = $requestData['user_id'] ?? null;
        $old_password = $requestData['old_password'] ?? null;
        $new_password = $requestData['new_password'] ?? null;

        if (!$user_id || !$old_password || !$new_password) {
            http_response_code(400);
            echo json_encode(['message' => 'Semua field wajib diisi']);
            return;
        }
        try {
            $pdo = Database::getConnection();
            $stmt = $pdo->prepare("SELECT password FROM users WHERE id = ?");
            $stmt->execute([$user_id]);
            $userData = $stmt->fetch();

            if (!$userData) {
                http_response_code(404);
                echo json_encode(['message' => 'User tidak ditemukan']);
                return;
            }

            // Verify old password (supports bcrypt, md5, and plain)
            $isValid = false;
            if (password_verify($old_password, $userData['password'])) {
                $isValid = true;
            } elseif (md5($old_password) === $userData['password']) {
                $isValid = true;
            } elseif ($old_password === $userData['password']) {
                $isValid = true;
            }

            if (!$isValid) {
                http_response_code(401);
                echo json_encode(['message' => 'Password lama tidak sesuai']);
                return;
            }

            $hashed = password_hash($new_password, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare("UPDATE users SET password = ? WHERE id = ?");
            $stmt->execute([$hashed, $user_id]);

            http_response_code(200);
            echo json_encode(['message' => 'Password berhasil diperbarui']);
        } catch (\PDOException $e) {
            http_response_code(500);
            error_log('Database error: ' . $e->getMessage());
            echo json_encode(['message' => 'Terjadi kesalahan pada server']);
        }
    }

    public function registerFace($postData) {
        $user_id = $postData['user_id'] ?? null;
        $image = $postData['image'] ?? null;
        
        if (!$user_id || !$image) {
            http_response_code(400);
            echo json_encode(['message' => 'User ID dan file gambar diperlukan']);
            return;
        }

        try {
            $pdo = Database::getConnection();
            
            // Get user's NIK and Nama
            $stmt = $pdo->prepare("
                SELECT u.id as user_id, u.face_verified_at, k.nik, k.nama_lengkap as nama_karyawan, kt.nik as nik_tt, kt.nama_lengkap as nama_tt
                FROM users u 
                LEFT JOIN karyawans k ON u.karyawan_id = k.id 
                LEFT JOIN karyawan_tidak_tetaps kt ON u.karyawan_tidak_tetap_id = kt.id
                WHERE u.id = ?
            ");
            $stmt->execute([$user_id]);
            $user = $stmt->fetch();

            if (!$user) {
                http_response_code(404);
                echo json_encode(['message' => 'User tidak ditemukan']);
                return;
            }

            // Jika wajah sudah pernah terverifikasi sebelumnya (re-registrasi), cek izin 'perbarui_wajah'
            if (!empty($user['face_verified_at'])) {
                $perms = FeaturePermissionController::getPermissionsForUser($pdo, (int)$user_id);
                if (empty($perms['perbarui_wajah'])) {
                    http_response_code(403);
                    echo json_encode(['message' => 'Akses ditolak. Anda tidak memiliki izin untuk memperbarui ulang wajah. Silakan hubungi IT atau HRD.']);
                    return;
                }
            }

            $verifiedImage = (new \App\Services\FaceVerificationService())->validateRegistration($image);

            $nik = $user['nik'] ?? $user['nik_tt'] ?? 'UNKNOWN';
            $nama = $user['nama_karyawan'] ?? $user['nama_tt'] ?? 'UNKNOWN';
            
            // Clean up strings for filename
            $nik = preg_replace('/[^A-Za-z0-9\-]/', '', $nik);
            $nama = preg_replace('/[^A-Za-z0-9\-]/', '_', $nama);
            $dateStr = date('Ymd_His');

            $upload_dir = UPLOAD_BASE_DIR . '/uploads/face_verifications/';
            if (!is_dir($upload_dir)) {
                mkdir($upload_dir, 0777, true);
            }
            
            // Parse base64 image
            $image_parts = explode(";base64,", $image);
            if (count($image_parts) != 2) {
                http_response_code(400);
                echo json_encode(['message' => 'Format gambar tidak valid']);
                return;
            }
            
            $image_type = 'jpeg';
            $image_base64 = $verifiedImage;
            
            $filename = $nik . '_' . $nama . '_' . $dateStr . '.' . $image_type;
            $target_path = $upload_dir . $filename;
            
            if (file_put_contents($target_path, $image_base64)) {
                $dbPath = 'uploads/face_verifications/' . $filename;
                $dbBase64 = 'data:image/jpeg;base64,' . base64_encode($image_base64);

                $hasBase64Col = (bool)$pdo->query("SHOW COLUMNS FROM users LIKE 'face_photo_base64'")->fetch();
                if ($hasBase64Col) {
                    $stmt = $pdo->prepare("UPDATE users SET face_verified_at = NOW(), face_photo_path = ?, face_photo_base64 = ? WHERE id = ?");
                    $stmt->execute([$dbPath, $dbBase64, $user_id]);
                } else {
                    $stmt = $pdo->prepare("UPDATE users SET face_verified_at = NOW(), face_photo_path = ? WHERE id = ?");
                    $stmt->execute([$dbPath, $user_id]);
                }

                http_response_code(200);
                echo json_encode([
                    'message' => 'Berhasil meregistrasi wajah',
                    'face_verification_url' => '/' . $dbPath . '?v=' . time()
                ]);
            } else {
                http_response_code(500);
                echo json_encode(['message' => 'Gagal menyimpan foto']);
            }
        } catch (\PDOException $e) {
            http_response_code(500);
            error_log('Database error: ' . $e->getMessage());
            echo json_encode(['message' => 'Terjadi kesalahan pada server']);
        } catch (\App\Services\FaceVerificationException $e) {
            http_response_code($e->getCode());
            echo json_encode(['message' => $e->getMessage()]);
        } catch (\Exception $e) {
            http_response_code(500);
            echo json_encode(['message' => 'Terjadi kesalahan sistem']);
        }
    }
}
