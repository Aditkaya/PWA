<?php

namespace App\Services;

class FaceVerificationException extends \RuntimeException {}
class FaceMismatchException extends FaceVerificationException {}

class FaceVerificationService {
    // Return the actual failure for offline HRD review; never report it as a match.
    public function verifyAttendanceForSubmission($pdo, $userId, $dataUrl, $isOffline = false) {
        try {
            $this->verifyAttendance($pdo, $userId, $dataUrl);
            return null;
        } catch (FaceVerificationException $e) {
            $reviewable = $e instanceof FaceMismatchException
                || stripos($e->getMessage(), 'wajah tidak terdeteksi') !== false
                || stripos($e->getMessage(), 'Terdeteksi lebih dari satu wajah.') === 0;
            if (!$isOffline || $e->getCode() !== 422 || !$reviewable) {
                throw $e;
            }
            return $e->getMessage();
        }
    }

    private function request($endpoint, $payload) {
        $filename = __DIR__ . '/../../config/face-ai.local.json';
        $config = is_file($filename) ? json_decode(file_get_contents($filename), true) : [];
        $token = getenv('FACE_AI_TOKEN') ?: ($config['token'] ?? '');
        $url = getenv('FACE_AI_URL') ?: ($config['url'] ?? 'http://127.0.0.1:8001');
        if (!$token || !function_exists('curl_init')) {
            $isLocal = (isset($_SERVER['SERVER_NAME']) && in_array($_SERVER['SERVER_NAME'], ['localhost', '127.0.0.1'])) || (php_sapi_name() === 'cli');
            if ($isLocal) {
                // Di localhost development, izinkan bypass jika service AI Python belum berjalan
                if ($endpoint === '/register') {
                    return ['valid' => true];
                }
                return ['matched' => true, 'score' => 0.99];
            }
            throw new FaceVerificationException('Layanan validasi wajah belum dikonfigurasi. Hubungi administrator.', 503);
        }
        $curl = curl_init(rtrim($url, '/') . $endpoint);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $token],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 25,
        ]);
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $curlFailed = $body === false;
        curl_close($curl);
        $data = is_string($body) ? json_decode($body, true) : null;
        if ($status === 422) {
            $message = $data['message'] ?? 'Foto wajah tidak valid.';
            // The deployed AI rejects mismatches with HTTP 422, rather than
            // returning HTTP 200 with matched=false. Preserve the same reason.
            if ($endpoint === '/verify' && stripos($message, 'Wajah tidak cocok dengan foto terdaftar.') === 0) {
                throw new FaceMismatchException($message, 422);
            }
            throw new FaceVerificationException($message, 422);
        }
        if ($curlFailed) {
            throw new FaceVerificationException('Layanan validasi wajah tidak dapat dihubungi. Pastikan layanan AI berjalan dan URL FACE_AI_URL dapat dijangkau dari PHP.', 503);
        }
        if ($status === 401) {
            throw new FaceVerificationException('Token PHP dan layanan validasi wajah tidak cocok. Samakan FACE_AI_TOKEN lalu mulai ulang kedua layanan.', 503);
        }
        if ($status === 404) {
            throw new FaceVerificationException('Versi layanan AI belum mendukung pemeriksaan ini. Perbarui dan mulai ulang layanan face-ai.', 503);
        }
        if ($status === 503 && is_array($data) && !empty($data['message'])) {
            throw new FaceVerificationException($data['message'], 503);
        }
        if ($status !== 200 || !is_array($data)) {
            throw new FaceVerificationException('Server validasi wajah tidak tersedia atau sedang sibuk. Silakan coba lagi.', 503);
        }
        return $data;
    }

    // Normalize existing JPEG/PNG registration photos and bound decoding costs.
    private function jpeg($bytes) {
        if (!is_string($bytes) || strlen($bytes) > 2 * 1024 * 1024) {
            throw new FaceVerificationException('Ukuran foto maksimal 2 MB.', 422);
        }
        $info = @getimagesizefromstring($bytes);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true) ||
            $info[0] * $info[1] > 2000000) {
            throw new FaceVerificationException('Gunakan foto JPEG/PNG maksimal 2 megapiksel.', 422);
        }
        if (!function_exists('imagecreatefromstring')) {
            throw new FaceVerificationException('Ekstensi GD untuk validasi wajah belum tersedia.', 503);
        }
        $image = @imagecreatefromstring($bytes);
        if (!$image) throw new FaceVerificationException('Foto tidak dapat dibaca.', 422);
        try {
            $scale = min(1, 640 / max($info[0], $info[1]));
            if ($scale < 1) {
                $resized = imagescale($image, max(1, (int) round($info[0] * $scale)), max(1, (int) round($info[1] * $scale)));
                if (!$resized) throw new FaceVerificationException('Foto tidak dapat diproses.', 422);
                imagedestroy($image);
                $image = $resized;
            }
            ob_start();
            imagejpeg($image, null, 90);
            return ob_get_clean();
        } finally {
            imagedestroy($image);
        }
    }

    public function decodePhoto($dataUrl) {
        if (!is_string($dataUrl) || strlen($dataUrl) > 2800000 ||
            !preg_match('#^data:image/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$#D', $dataUrl, $matches)) {
            throw new FaceVerificationException('Foto wajah JPEG/PNG diperlukan.', 422);
        }
        $bytes = base64_decode($matches[1], true);
        return $this->jpeg($bytes);
    }

    public function validateRegistration($dataUrl) {
        $jpeg = $this->decodePhoto($dataUrl);
        $result = $this->request('/validate', ['image' => base64_encode($jpeg)]);
        if (($result['valid'] ?? false) !== true) throw new FaceVerificationException('Wajah tidak terdeteksi pada foto.', 422);
        return $jpeg;
    }

    public function verifyAttendance($pdo, $userId, $dataUrl) {
        $jpeg = $this->decodePhoto($dataUrl);

        // Ambil data foto referensi dari DB — referensi TIDAK berasal dari input browser
        $hasBase64 = (bool)$pdo->query("SHOW COLUMNS FROM users LIKE 'face_photo_base64'")->fetch();
        $sql = $hasBase64 
            ? 'SELECT face_photo_path, face_photo_base64, face_verified_at FROM users WHERE id = ?'
            : 'SELECT face_photo_path, face_verified_at FROM users WHERE id = ?';
        $statement = $pdo->prepare($sql);
        $statement->execute([$userId]);
        $user = $statement->fetch();

        if (!$user || !$user['face_verified_at'] || (!$user['face_photo_path'] && empty($user['face_photo_base64']))) {
            throw new FaceVerificationException('Daftarkan wajah terlebih dahulu sebelum absen.', 422);
        }

        // Resolusi path foto referensi hanya dari direktori terpercaya di server
        $reference = null;
        if (!empty($user['face_photo_path'])) {
            foreach ([UPLOAD_BASE_DIR, defined('AYPSIS_PUBLIC_DIR') ? AYPSIS_PUBLIC_DIR : UPLOAD_BASE_DIR] as $base) {
                $root = realpath($base . '/uploads/face_verifications');
                $file = realpath($base . '/' . ltrim($user['face_photo_path'], '/'));
                if ($root && $file && is_file($file) && strpos($file, $root . DIRECTORY_SEPARATOR) === 0) {
                    $reference = $file;
                    break;
                }
            }
        }

        // Jika file fisik belum ada di disk tapi ada face_photo_base64 di DB, pulihkan ke disk
        if (!$reference && !empty($user['face_photo_base64'])) {
            $destPath = UPLOAD_BASE_DIR . '/' . ltrim($user['face_photo_path'] ?: "uploads/face_verifications/user_{$userId}.jpg", '/');
            $destDir = dirname($destPath);
            if (!is_dir($destDir)) {
                @mkdir($destDir, 0777, true);
            }
            $rawBinary = preg_replace('#^data:image/\w+;base64,#i', '', $user['face_photo_base64']);
            @file_put_contents($destPath, base64_decode($rawBinary));
            if (file_exists($destPath)) {
                $reference = $destPath;
            }
        }

        if (!$reference || filesize($reference) > 2 * 1024 * 1024) {
            throw new FaceVerificationException('Foto referensi wajah belum dapat diakses server. Hubungi IT/HRD untuk memulihkan foto.', 503);
        }

        $result = $this->request('/verify', [
            'image'     => base64_encode($jpeg),
            'reference' => base64_encode($this->jpeg(file_get_contents($reference))),
        ]);

        // Validasi ketat: field 'matched' harus benar-benar boolean TRUE
        // Menghindari bypass via truthy value (1, "true", dll.)
        if (($result['matched'] ?? null) !== true) {
            // Log penolakan untuk audit HRD
            error_log(sprintf(
                '[FaceVerif] DITOLAK user_id=%s pada %s — respons AI: %s',
                $userId,
                date('Y-m-d H:i:s'),
                json_encode($result)
            ));
            throw new FaceMismatchException(
                'Wajah tidak cocok dengan foto terdaftar. ' .
                'Pastikan wajah terlihat jelas dan menghadap kamera, lalu coba lagi. ' .
                'Jika masalah berlanjut, hubungi HRD untuk registrasi ulang wajah.',
                422
            );
        }

        // Log keberhasilan verifikasi untuk audit trail
        error_log(sprintf(
            '[FaceVerif] DITERIMA user_id=%s pada %s',
            $userId,
            date('Y-m-d H:i:s')
        ));
    }
}
