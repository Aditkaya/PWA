<?php
namespace App\Http\Controllers;

require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../Services/PwaSession.php';
require_once __DIR__ . '/../../Services/SuratJalanProgress.php';
require_once __DIR__ . '/../../Services/SuratJalanReceipt.php';

use App\Services\PwaSession;
use App\Services\SuratJalanProgress;
use App\Services\SuratJalanReceipt;
use Database;
use PDO;

class SuratJalanController
{
    private function documents(): string
    {
        $common = ['no_surat_jalan', 'status', 'status_surat_jalan', 'kegiatan', 'pengirim', 'jenis_barang',
            'supir', 'supir2', 'no_plat', 'tujuan_pengambilan', 'tujuan_pengiriman', 'alamat_penerima',
            'no_kontainer', 'no_seal', 'tipe_kontainer', 'aktifitas'];
        $branches = [];
        foreach (SuratJalanProgress::SOURCES as $table => $config) {
            $bongkaran = $table === 'surat_jalan_bongkarans';
            $parts = ['id', "'$table' AS source", 'tanggal_surat_jalan', 'tanggal_muat', 'waktu_berangkat',
                'tanggal_berangkat',
                $bongkaran ? '0 AS is_supir_customer' : 'is_supir_customer'];
            foreach ($common as $field) {
                $expression = $field;
                if ($bongkaran) $expression = ['no_surat_jalan' => 'nomor_surat_jalan', 'status_surat_jalan' => 'NULL', 'alamat_penerima' => 'tujuan_alamat'][$field] ?? $field;
                $parts[] = "CONVERT($expression USING utf8mb4) COLLATE utf8mb4_unicode_ci AS $field";
            }
            $branches[] = 'SELECT ' . implode(', ', $parts) . ' FROM ' . $table;
        }
        return '(' . implode(' UNION ALL ', $branches) . ') documents';
    }

    private function identity(PDO $pdo, int $userId): ?array
    {
        $statement = $pdo->prepare('SELECT k.id, k.nama_lengkap, k.pekerjaan, u.status
            FROM users u LEFT JOIN karyawans k ON k.id = u.karyawan_id WHERE u.id = ?');
        $statement->execute([$userId]);
        $identity = $statement->fetch(PDO::FETCH_ASSOC);
        $job = strtoupper(preg_replace('/\s+/', ' ', trim($identity['pekerjaan'] ?? '')));
        if (!$identity || $identity['status'] !== 'approved' || !in_array($job, ['SUPIR TRUCK', 'SUPIR TRAILER'], true)) {
            http_response_code(403);
            echo json_encode(['message' => 'Surat jalan hanya tersedia untuk akun supir yang disetujui.']);
            return null;
        }
        $name = trim($identity['nama_lengkap'] ?? '');
        // Surat jalan stores a driver name. Employees in other jobs with the
        // same name must not make a uniquely identified driver ambiguous.
        $duplicate = $pdo->prepare('SELECT id, pekerjaan FROM karyawans WHERE LOWER(TRIM(nama_lengkap)) = LOWER(?)');
        $duplicate->execute([$name]);
        $driverIds = [];
        foreach ($duplicate->fetchAll(PDO::FETCH_ASSOC) as $candidate) {
            $candidateJob = strtoupper(preg_replace('/\s+/', ' ', trim($candidate['pekerjaan'] ?? '')));
            if (in_array($candidateJob, ['SUPIR TRUCK', 'SUPIR TRAILER'], true)) $driverIds[] = (int) $candidate['id'];
        }
        if ($name === '' || count($driverIds) !== 1 || $driverIds[0] !== (int) $identity['id']) {
            http_response_code(409);
            echo json_encode(['message' => 'Identitas supir belum lengkap atau namanya tidak unik. Hubungi admin untuk memastikan penugasan surat jalan.']);
            return null;
        }
        $identity['nama_lengkap'] = $name;
        return $identity;
    }

    public function index(array $params = []): void
    {
        header('Cache-Control: no-store');
        $userId = PwaSession::userId();
        if (!$userId) {
            http_response_code(401);
            echo json_encode(['message' => 'Silakan login kembali untuk melihat surat jalan.']);
            return;
        }
        try {
            $pdo = Database::getConnection();
            $identity = $this->identity($pdo, (int) $userId);
            if (!$identity) return;
            $name = $identity['nama_lengkap'];
            $page = max(1, min(100000, (int) ($params['page'] ?? 1)));
            $query = trim(is_string($params['q'] ?? null) ? $params['q'] : '');
            if (strlen($query) > 200) {
                http_response_code(400);
                echo json_encode(['message' => 'Pencarian maksimal 200 karakter.']);
                return;
            }
            $where = ' WHERE (LOWER(TRIM(supir)) = LOWER(?) OR LOWER(TRIM(supir2)) = LOWER(?))
                AND COALESCE(is_supir_customer, 0) = 0
                AND LOWER(TRIM(REPLACE(REPLACE(COALESCE(status, \'\'), \'_\', \' \'), \'-\', \' \')))
                    IN (\'approved\', \'fully approved\', \'active\', \'belum masuk checkpoint\', \'dalam perjalanan\')
                AND LOWER(TRIM(REPLACE(REPLACE(COALESCE(status, \'\'), \'_\', \' \'), \'-\', \' \')))
                    NOT IN (\'checkpoint\', \'sudah checkpoint\', \'sudah masuk checkpoint\')
                AND LOWER(TRIM(REPLACE(REPLACE(COALESCE(status_surat_jalan, \'\'), \'_\', \' \'), \'-\', \' \')))
                    NOT IN (\'checkpoint\', \'sudah checkpoint\', \'sudah masuk checkpoint\')';
            $bindings = [$name, $name];
            if (array_key_exists('source', $params)) {
                if (!is_string($params['source']) || !isset(SuratJalanProgress::SOURCES[$params['source']])) {
                    http_response_code(400);
                    echo json_encode(['message' => 'Jenis surat jalan tidak valid.']);
                    return;
                }
                $where .= ' AND source = ?';
                $bindings[] = $params['source'];
            }
            if ($query !== '') {
                $where .= ' AND (no_surat_jalan LIKE ? OR no_plat LIKE ? OR tujuan_pengiriman LIKE ? OR no_kontainer LIKE ?)';
                $search = '%' . strtr($query, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
                $where = str_replace('LIKE ?', "LIKE ? ESCAPE '!'", $where);
                array_push($bindings, $search, $search, $search, $search);
            }
            SuratJalanReceipt::synchronize($pdo, $name, $params['source'] ?? null);
            $documents = $this->documents();
            $count = $pdo->prepare('SELECT COUNT(*) FROM ' . $documents . $where);
            $count->execute($bindings);
            $total = (int) $count->fetchColumn();
            $lastPage = max(1, (int) ceil($total / 20));
            $page = min($page, $lastPage);
            $offset = ($page - 1) * 20;
            $priority = "CASE WHEN LOWER(TRIM(REPLACE(REPLACE(COALESCE(status, ''), '_', ' '), '-', ' ')))
                NOT IN ('checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint', 'gate in', 'gate out', 'completed', 'cancelled', 'rejected')
                AND LOWER(TRIM(REPLACE(REPLACE(COALESCE(status_surat_jalan, ''), '_', ' '), '-', ' ')))
                NOT IN ('checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint') THEN 1 ELSE 0 END";
            $rows = $pdo->prepare('SELECT ' . $priority . ' AS needs_checkpoint, id, source, no_surat_jalan, tanggal_surat_jalan, status, status_surat_jalan,
                kegiatan, pengirim, jenis_barang, supir, supir2, no_plat, tujuan_pengambilan, tujuan_pengiriman,
                alamat_penerima, no_kontainer, no_seal, tipe_kontainer, tanggal_muat, tanggal_berangkat,
                waktu_berangkat, aktifitas FROM ' . $documents . $where .
                ' ORDER BY needs_checkpoint DESC, tanggal_surat_jalan DESC, id DESC, source ASC LIMIT 20 OFFSET ' . $offset);
            $rows->execute($bindings);
            $data = $rows->fetchAll(PDO::FETCH_ASSOC);
            SuratJalanProgress::ensure($pdo);
            if ($data) {
                $byId = [];
                foreach (SuratJalanProgress::SOURCES as $source => $config) {
                    $ids = array_column(array_filter($data, static fn($row) => $row['source'] === $source), 'id');
                    if (!$ids) continue;
                    $progress = $pdo->prepare('SELECT surat_jalan_id, started_at, completed_at FROM ' . $config['progress'] .
                        ' WHERE surat_jalan_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')');
                    $progress->execute($ids);
                    foreach ($progress->fetchAll(PDO::FETCH_ASSOC) as $item) $byId[$source . ':' . $item['surat_jalan_id']] = $item;
                }
                $data = array_map(static function ($row) use ($byId) {
                    $item = $byId[$row['source'] . ':' . $row['id']] ?? [];
                    $row['started_at'] = $item['started_at'] ?? null;
                    $row['completed_at'] = $item['completed_at'] ?? null;
                    return SuratJalanProgress::decorate($row);
                }, $data);
            }
            echo json_encode(['data' => $data,
                'meta' => ['total' => $total, 'page' => $page, 'last_page' => $lastPage]]);
        } catch (\Throwable $e) {
            error_log('Driver surat jalan: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['message' => 'Surat jalan gagal dimuat. Silakan coba kembali.']);
        }
    }

    public function progress(int $id, array $input): void
    {
        header('Cache-Control: no-store');
        $userId = PwaSession::userId();
        if (!$userId) {
            http_response_code(401);
            echo json_encode(['message' => 'Silakan login kembali.']);
            return;
        }
        $action = $input['action'] ?? null;
        $source = $input['source'] ?? 'surat_jalans';
        if (!is_string($source) || !isset(SuratJalanProgress::SOURCES[$source]) || !in_array($action, ['mulai', 'selesai'], true)) {
            http_response_code(400);
            echo json_encode(['message' => 'Aksi perjalanan tidak valid.']);
            return;
        }
        $pdo = null;
        $config = SuratJalanProgress::SOURCES[$source];
        $progressTable = $config['progress'];
        try {
            $pdo = Database::getConnection();
            $identity = $this->identity($pdo, (int) $userId);
            if (!$identity) return;
            SuratJalanProgress::ensure($pdo);
            $pdo->beginTransaction();
            SuratJalanReceipt::synchronize($pdo, $identity['nama_lengkap'], $source, $id);
            // Lock the source record too: a concurrent checkpoint must serialize with this action.
            $documentStatus = $source === 'surat_jalans' ? 'status_surat_jalan' : 'NULL AS status_surat_jalan';
            $customerScope = $source === 'surat_jalans' ? ' AND COALESCE(is_supir_customer, 0) = 0' : '';
            $statement = $pdo->prepare('SELECT id, status, ' . $documentStatus . ' FROM ' . $source . ' WHERE id = ?
                AND (LOWER(TRIM(supir)) = LOWER(?) OR LOWER(TRIM(supir2)) = LOWER(?))
                ' . $customerScope . ' FOR UPDATE');
            $statement->execute([$id, $identity['nama_lengkap'], $identity['nama_lengkap']]);
            $row = $statement->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                $pdo->rollBack();
                http_response_code(404);
                echo json_encode(['message' => 'Surat jalan tidak ditemukan untuk akun Anda.']);
                return;
            }
            $row['source'] = $source;
            $statement = $pdo->prepare('SELECT started_at, completed_at FROM ' . $progressTable . ' WHERE surat_jalan_id = ? FOR UPDATE');
            $statement->execute([$id]);
            $progress = $statement->fetch(PDO::FETCH_ASSOC) ?: ['started_at' => null, 'completed_at' => null];
            $row = array_merge($row, $progress);
            if (!SuratJalanProgress::actions($row)[$action]) {
                // Keep a receipt-driven checkpoint even when it blocks the requested action.
                $pdo->commit();
                http_response_code(409);
                echo json_encode(['message' => 'Aksi tidak dapat dilakukan. Surat jalan sudah Checkpoint, sudah selesai, atau progres perjalanan telah berubah. Muat ulang data.']);
                return;
            }
            if ($action === 'mulai') {
                $statement = $pdo->prepare('INSERT INTO ' . $progressTable . ' (surat_jalan_id, started_at, started_by) VALUES (?, NOW(), ?)');
            } else {
                $statement = $pdo->prepare('UPDATE ' . $progressTable . ' SET completed_at = NOW(), completed_by = ? WHERE surat_jalan_id = ?');
            }
            $statement->execute($action === 'mulai' ? [$id, $userId] : [$userId, $id]);
            $row['status'] = $action === 'mulai' ? 'dalam perjalanan' : $config['checkpoint'];
            $departure = $action === 'mulai' ? ', tanggal_berangkat = CURDATE(), waktu_berangkat = NOW()' : '';
            $statement = $pdo->prepare('UPDATE ' . $source . ' SET status = ?, updated_at = NOW()' . $departure . ' WHERE id = ?');
            $statement->execute([$row['status'], $id]);
            $statement = $pdo->prepare('SELECT tanggal_berangkat, waktu_berangkat FROM ' . $source . ' WHERE id = ?');
            $statement->execute([$id]);
            $row = array_merge($row, $statement->fetch(PDO::FETCH_ASSOC));
            $statement = $pdo->prepare('SELECT started_at, completed_at FROM ' . $progressTable . ' WHERE surat_jalan_id = ?');
            $statement->execute([$id]);
            $row = SuratJalanProgress::decorate(array_merge($row, $statement->fetch(PDO::FETCH_ASSOC)));
            $pdo->commit();
            echo json_encode(['message' => $action === 'mulai' ? 'Perjalanan berhasil dimulai.' : 'Perjalanan berhasil diselesaikan.', 'data' => $row]);
        } catch (\Throwable $e) {
            if ($pdo && $pdo->inTransaction()) $pdo->rollBack();
            error_log('Driver progress: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['message' => 'Progres perjalanan gagal disimpan. Silakan coba kembali.']);
        }
    }
}
