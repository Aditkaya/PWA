<?php
require_once __DIR__ . '/../app/Http/Controllers/SuratJalanController.php';

use App\Http\Controllers\SuratJalanController;
use App\Services\PwaSession;

// All employee/account fixtures are temporary and never change business data.
$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pwa-identity-test-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
session_save_path($directory);
$pdo = Database::getConnection();
$token = null;
ob_start();
function identityRequest(): int {
    http_response_code(200);
    ob_start();
    (new SuratJalanController())->index();
    $result = json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
    $code = http_response_code();
    if ($code === 200 && $result['meta']['total'] !== 0) throw new RuntimeException('Unexpected fixture assignments');
    return $code;
}
function identityCheck(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
try {
    $pdo->exec('CREATE TEMPORARY TABLE karyawans (id BIGINT PRIMARY KEY, nik VARCHAR(20), nama_lengkap VARCHAR(255), pekerjaan VARCHAR(255), nama_panggilan VARCHAR(255) NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE users (id BIGINT PRIMARY KEY, karyawan_id BIGINT, status VARCHAR(50))');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terimas (surat_jalan_id BIGINT, deleted_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terima_bongkarans (surat_jalan_bongkaran_id BIGINT)');
    $pdo->exec("INSERT INTO karyawans (id, nik, nama_lengkap, pekerjaan) VALUES
        (1, '0012', 'PWA-IDENTITY-FIXTURE-ABDULLAH', 'SUPIR TRUCK'),
        (2, '0964', 'PWA-IDENTITY-FIXTURE-ABDULLAH', NULL)");
    $pdo->exec("INSERT INTO users VALUES (1, 1, 'approved')");
    $token = PwaSession::issue(1);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    identityCheck(identityRequest() === 200, 'Non-driver namesake blocked the linked driver');
    $pdo->exec("UPDATE karyawans SET pekerjaan = 'STAFF' WHERE id = 2");
    identityCheck(identityRequest() === 200, 'Staff namesake blocked driver');
    $pdo->exec("UPDATE karyawans SET pekerjaan = 'SUPIR TRAILER' WHERE id = 2");
    identityCheck(identityRequest() === 409, 'Two actual drivers with same name were treated as unique');
    $pdo->exec("UPDATE karyawans SET nama_lengkap = 'OTHER-IDENTITY-FIXTURE' WHERE id = 2");
    $pdo->exec("UPDATE karyawans SET pekerjaan = ' supir   truck ' WHERE id = 1");
    identityCheck(identityRequest() === 200, 'Driver job normalization failed');
    $pdo->exec("UPDATE karyawans SET pekerjaan = NULL WHERE id = 1");
    identityCheck(identityRequest() === 403, 'Non-driver account accessed surat jalan');
    ob_end_clean();
    echo "5 driver identity checks passed: linked employee, non-driver namesakes, ambiguous drivers, job normalization, role restriction.\n";
} finally {
    foreach (['users', 'karyawans', 'tanda_terimas', 'tanda_terima_bongkarans'] as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS ' . $table);
    if ($token && is_file($directory . DIRECTORY_SEPARATOR . 'sess_' . $token)) unlink($directory . DIRECTORY_SEPARATOR . 'sess_' . $token);
    rmdir($directory);
}
