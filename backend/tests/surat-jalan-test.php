<?php
require_once __DIR__ . '/../app/Http/Controllers/SuratJalanController.php';

use App\Http\Controllers\SuratJalanController;
use App\Services\PwaSession;

// Receipt tables are shadowed with empty temporary tables so no business statuses are changed.
$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pwa-surat-test-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
session_save_path($directory);
$tokens = [];
ob_start();
function requestSurat(array $params = []): array {
    http_response_code(200);
    ob_start();
    (new SuratJalanController())->index($params);
    $body = json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
    return [http_response_code(), $body];
}
function verifySurat(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
try {
    unset($_SERVER['HTTP_AUTHORIZATION']);
    [$code] = requestSurat(['user_id' => 1]);
    verifySurat($code === 401, 'Unauthenticated request accepted');
    $pdo = Database::getConnection();
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terimas (surat_jalan_id BIGINT, deleted_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terima_bongkarans (surat_jalan_bongkaran_id BIGINT)');
    $identity = $pdo->query("SELECT u.id, k.nama_lengkap FROM users u JOIN karyawans k ON k.id = u.karyawan_id
        WHERE u.status = 'approved' AND UPPER(TRIM(k.pekerjaan)) IN ('SUPIR TRUCK','SUPIR TRAILER')
        AND (SELECT COUNT(*) FROM karyawans other WHERE LOWER(TRIM(other.nama_lengkap)) = LOWER(TRIM(k.nama_lengkap))) = 1
        AND EXISTS (SELECT 1 FROM surat_jalans s WHERE COALESCE(s.is_supir_customer,0) = 0
            AND (LOWER(TRIM(s.supir)) = LOWER(TRIM(k.nama_lengkap)) OR LOWER(TRIM(s.supir2)) = LOWER(TRIM(k.nama_lengkap))))
        LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    verifySurat((bool) $identity, 'No approved driver with surat jalan available for integration test');
    $tokens[] = $token = PwaSession::issue($identity['id']);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    [$code, $body] = requestSurat(['user_id' => 999999, 'supir' => 'another driver']);
    verifySurat($code === 200, 'Driver request failed');
    verifySurat(count($body['data']) <= 20, 'Invalid page size');
    $expected = $pdo->prepare("SELECT id, 'surat_jalans' AS source, tanggal_surat_jalan, status, status_surat_jalan FROM surat_jalans WHERE COALESCE(is_supir_customer,0) = 0
        AND (LOWER(TRIM(supir)) = LOWER(?) OR LOWER(TRIM(supir2)) = LOWER(?))
        UNION ALL SELECT id, 'surat_jalan_bongkarans' AS source, tanggal_surat_jalan, status, NULL AS status_surat_jalan FROM surat_jalan_bongkarans
        WHERE LOWER(TRIM(supir)) = LOWER(?) OR LOWER(TRIM(supir2)) = LOWER(?)
        ORDER BY tanggal_surat_jalan DESC, id DESC, source ASC");
    $expected->execute(array_fill(0, 4, trim($identity['nama_lengkap'])));
    $key = static fn($row) => $row['source'] . ':' . $row['id'];
    $expectedRows = $expected->fetchAll(PDO::FETCH_ASSOC);
    $isCheckpoint = static function ($row) {
        foreach (['status', 'status_surat_jalan'] as $field) {
            $status = strtolower(preg_replace('/[\s_-]+/', ' ', trim($row[$field] ?? '')));
            if (in_array($status, ['checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint'], true)) return true;
        }
        return false;
    };
    $approved = static fn($row) => in_array(strtolower(str_replace('_', ' ', trim($row['status'] ?? ''))), ['approved', 'fully approved', 'active', 'belum masuk checkpoint', 'dalam perjalanan'], true);
    $expectedRows = array_values(array_filter($expectedRows, static fn($row) => !$isCheckpoint($row) && $approved($row)));
    foreach ($body['data'] as $row) verifySurat($approved($row), 'Unapproved document visible');
    foreach ($body['data'] as $row) verifySurat(!$isCheckpoint($row), 'Checkpoint document still visible');
    $needsCheckpoint = static function ($row) {
        $status = strtolower(str_replace('_', ' ', trim($row['status'] ?? '')));
        $documentStatus = strtolower(str_replace('_', ' ', trim($row['status_surat_jalan'] ?? '')));
        return !in_array($status, ['checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint', 'gate in', 'gate out', 'completed', 'cancelled', 'rejected'], true)
            && !in_array($documentStatus, ['checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint'], true);
    };
    usort($expectedRows, static function ($a, $b) use ($needsCheckpoint) {
        return ($needsCheckpoint($b) <=> $needsCheckpoint($a))
            ?: strcmp($b['tanggal_surat_jalan'] ?? '', $a['tanggal_surat_jalan'] ?? '')
            ?: ((int) $b['id'] <=> (int) $a['id']) ?: strcmp($a['source'], $b['source']);
    });
    $ids = array_map($key, $expectedRows);
    foreach ($body['data'] as $row) verifySurat($row['needs_checkpoint'] === $needsCheckpoint($row), 'Highlight does not follow source status');
    verifySurat($body['meta']['total'] === count($ids), 'Incorrect ownership count');
    verifySurat(array_map($key, $body['data']) === array_slice($ids, 0, 20), 'Foreign records or wrong order');
    foreach (['surat_jalans', 'surat_jalan_bongkarans'] as $source) {
        [$code, $separate] = requestSurat(['source' => $source]);
        $sourceIds = array_values(array_filter($ids, static fn($id) => str_starts_with($id, $source . ':')));
        verifySurat($code === 200 && $separate['meta']['total'] === count($sourceIds), 'Source-specific count incorrect');
        verifySurat(array_map($key, $separate['data']) === array_slice($sourceIds, 0, 20), 'Tab mixes sources or paginates incorrectly');
    }
    [$code] = requestSurat(['source' => 'invalid_table']);
    verifySurat($code === 400, 'Unknown list source accepted');
    [$code, $last] = requestSurat(['page' => 100000]);
    verifySurat($code === 200 && $last['meta']['page'] === $last['meta']['last_page'], 'Page clamp failed');
    [$code, $filtered] = requestSurat(['q' => '%']);
    verifySurat($code === 200, 'Literal wildcard search failed');
    foreach ($filtered['data'] as $row) {
        verifySurat(str_contains(implode(' ', [$row['no_surat_jalan'], $row['no_plat'], $row['tujuan_pengiriman'], $row['no_kontainer']]), '%'), 'Wildcard was not escaped');
    }
    [$code] = requestSurat(['q' => str_repeat('a', 201)]);
    verifySurat($code === 400, 'Oversized search accepted');
    $bongkaranDriver = $pdo->query("SELECT u.id FROM users u JOIN karyawans k ON k.id = u.karyawan_id
        WHERE u.status = 'approved' AND UPPER(TRIM(k.pekerjaan)) IN ('SUPIR TRUCK','SUPIR TRAILER')
        AND (SELECT COUNT(*) FROM karyawans other WHERE LOWER(TRIM(other.nama_lengkap)) = LOWER(TRIM(k.nama_lengkap))) = 1
        AND EXISTS (SELECT 1 FROM surat_jalan_bongkarans b WHERE LOWER(TRIM(b.supir)) = LOWER(TRIM(k.nama_lengkap))
            OR LOWER(TRIM(b.supir2)) = LOWER(TRIM(k.nama_lengkap)))
        AND EXISTS (SELECT 1 FROM surat_jalan_bongkarans b WHERE
            (LOWER(TRIM(b.supir)) = LOWER(TRIM(k.nama_lengkap)) OR LOWER(TRIM(b.supir2)) = LOWER(TRIM(k.nama_lengkap)))
            AND COALESCE(b.status,'') IN ('active','approved','fully_approved','belum masuk checkpoint','dalam perjalanan','dalam_perjalanan')) LIMIT 1")->fetchColumn();
    if ($bongkaranDriver) {
    $tokens[] = $token = PwaSession::issue($bongkaranDriver);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    $foundBongkaran = false;
    for ($testPage = 1; $testPage <= 1000; $testPage++) {
        [$code, $combined] = requestSurat(['page' => $testPage]);
        verifySurat($code === 200, 'Combined list failed');
        foreach ($combined['data'] as $row) {
            if ($row['source'] !== 'surat_jalan_bongkarans') continue;
            $original = $pdo->prepare('SELECT nomor_surat_jalan, tujuan_alamat, status FROM surat_jalan_bongkarans WHERE id = ?');
            $original->execute([$row['id']]);
            $original = $original->fetch(PDO::FETCH_ASSOC);
            verifySurat($row['no_surat_jalan'] === $original['nomor_surat_jalan'] && $row['alamat_penerima'] === $original['tujuan_alamat'] && $row['status'] === $original['status'], 'Bongkaran field mapping changed source data');
            $foundBongkaran = true;
            break;
        }
        if ($foundBongkaran || $testPage >= $combined['meta']['last_page']) break;
    }
    verifySurat($foundBongkaran, 'Bongkaran missing from combined list');
    }
    $nonDriver = $pdo->query("SELECT u.id FROM users u LEFT JOIN karyawans k ON k.id = u.karyawan_id
        WHERE COALESCE(UPPER(TRIM(k.pekerjaan)), '') NOT IN ('SUPIR TRUCK','SUPIR TRAILER') LIMIT 1")->fetchColumn();
    verifySurat((bool) $nonDriver, 'No non-driver test account');
    $tokens[] = $token = PwaSession::issue($nonDriver);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    [$code] = requestSurat();
    verifySurat($code === 403, 'Non-driver request accepted');
    ob_end_clean();
    echo "Surat jalan checks passed: authentication, driver access, ownership, ordering, pagination, literal search, input limits.\n";
} finally {
    if (isset($pdo)) {
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS tanda_terimas');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS tanda_terima_bongkarans');
    }
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
    foreach ($tokens as $token) {
        $path = $directory . DIRECTORY_SEPARATOR . 'sess_' . $token;
        if (is_file($path)) unlink($path);
    }
    rmdir($directory);
}
