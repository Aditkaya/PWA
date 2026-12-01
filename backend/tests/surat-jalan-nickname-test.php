<?php
require_once __DIR__ . '/../app/Http/Controllers/SuratJalanController.php';

use App\Http\Controllers\SuratJalanController;
use App\Services\PwaSession;

$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pwa-nickname-test-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
session_save_path($directory);
$pdo = Database::getConnection();
$token = null;
$tables = ['users', 'karyawans', 'surat_jalans', 'surat_jalan_bongkarans', 'tanda_terimas', 'tanda_terima_bongkarans', 'surat_jalan_driver_progress', 'surat_jalan_bongkaran_driver_progress'];
ob_start();
function nicknameAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
function nicknameRequest(?int $id = null, string $source = 'surat_jalans', string $action = 'mulai'): array {
    http_response_code(200);
    ob_start();
    $controller = new SuratJalanController();
    if ($id === null) $controller->index();
    else $controller->progress($id, ['source' => $source, 'action' => $action]);
    return [http_response_code(), json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)];
}
try {
    // Temporary tables keep every fixture, receipt and action isolated from business data.
    $pdo->exec('CREATE TEMPORARY TABLE users (id BIGINT PRIMARY KEY, karyawan_id BIGINT, status VARCHAR(50))');
    $pdo->exec('CREATE TEMPORARY TABLE karyawans (id BIGINT PRIMARY KEY, nama_lengkap VARCHAR(255), nama_panggilan VARCHAR(255), pekerjaan VARCHAR(255))');
    $pdo->exec("INSERT INTO users VALUES (1,1,'approved')");
    $pdo->exec("INSERT INTO karyawans VALUES (1,'ABDULLAH FIXTURE','DULOH FIXTURE','SUPIR TRUCK'), (2,'OTHER DRIVER','OTHER NICK','SUPIR TRAILER'), (3,'ABDULLAH FIXTURE',NULL,NULL)");
    $columns = ['no_surat_jalan','status','status_surat_jalan','kegiatan','pengirim','jenis_barang','supir','supir2','no_plat','tujuan_pengambilan','tujuan_pengiriman','alamat_penerima','no_kontainer','no_seal','tipe_kontainer','aktifitas'];
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalans (id BIGINT PRIMARY KEY, tanggal_surat_jalan DATE, tanggal_muat DATE, tanggal_berangkat DATE, waktu_berangkat DATETIME, updated_at DATETIME, is_supir_customer TINYINT DEFAULT 0, ' . implode(',', array_map(static fn($column) => $column . ' VARCHAR(255) NULL', $columns)) . ') ENGINE=InnoDB');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_bongkarans LIKE surat_jalans');
    $pdo->exec('ALTER TABLE surat_jalan_bongkarans ADD nomor_surat_jalan VARCHAR(255), ADD tujuan_alamat VARCHAR(255)');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terimas (surat_jalan_id BIGINT, deleted_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terima_bongkarans (surat_jalan_bongkaran_id BIGINT)');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_driver_progress (surat_jalan_id BIGINT PRIMARY KEY, started_at DATETIME, started_by BIGINT, completed_at DATETIME, completed_by BIGINT) ENGINE=InnoDB');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_bongkaran_driver_progress LIKE surat_jalan_driver_progress');
    $pdo->exec("INSERT INTO surat_jalans (id,supir,status) VALUES (1,' duloh fixture ','active'),(2,'ABDULLAH FIXTURE','active'),(3,'OTHER DRIVER','active'),(4,'DULOH FIXTURE','draft'),(5,'DULOH FIXTURE','sudah_checkpoint')");
    $pdo->exec("INSERT INTO surat_jalan_bongkarans (id,supir,supir2,status) VALUES (1,'OTHER DRIVER','DULOH FIXTURE','active')");
    $token = PwaSession::issue(1);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    [$code, $body] = nicknameRequest();
    nicknameAssert($code === 200 && $body['meta']['total'] === 3, 'Full name/nickname/secondary nickname assignments not scoped correctly');
    [$code] = nicknameRequest(1);
    nicknameAssert($code === 200, 'Nickname cannot start regular surat jalan');
    [$code] = nicknameRequest(1, 'surat_jalans', 'selesai');
    nicknameAssert($code === 200, 'Nickname cannot finish regular surat jalan');
    [$code] = nicknameRequest(1, 'surat_jalan_bongkarans');
    nicknameAssert($code === 200, 'Secondary nickname cannot start bongkaran');
    $pdo->exec('INSERT INTO tanda_terima_bongkarans VALUES (1)');
    [$code, $body] = nicknameRequest();
    nicknameAssert($code === 200 && $body['meta']['total'] === 1, 'Nickname receipt did not synchronize and hide checkpoint document');
    nicknameAssert($pdo->query('SELECT status FROM surat_jalan_bongkarans WHERE id=1')->fetchColumn() === 'sudah masuk checkpoint', 'Nickname receipt status not persisted');
    $pdo->exec("INSERT INTO surat_jalans (id,supir,status) VALUES (6,'DULOH FIXTURE','active')");
    $pdo->exec("UPDATE karyawans SET nama_panggilan='DULOH FIXTURE' WHERE id=2");
    [$code, $body] = nicknameRequest();
    nicknameAssert($code === 200 && $body['meta']['total'] === 1 && (int) $body['data'][0]['id'] === 2, 'Ambiguous nickname leaked assignments or blocked unique full name');
    [$code] = nicknameRequest(6);
    nicknameAssert($code === 404, 'Ambiguous nickname granted mutation access');
    $pdo->exec("UPDATE karyawans SET nama_lengkap='DULOH FIXTURE',nama_panggilan=NULL WHERE id=2");
    [$code] = nicknameRequest(6);
    nicknameAssert($code === 404, 'Nickname/full-name collision granted access');
    ob_end_clean();
    echo "Nickname checks passed: both names, both drivers, both sources, start/finish, receipt sync, approval/checkpoint filters and alias collisions.\n";
} finally {
    if ($pdo->inTransaction()) $pdo->rollBack();
    foreach ($tables as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS ' . $table);
    if ($token && is_file($directory . DIRECTORY_SEPARATOR . 'sess_' . $token)) unlink($directory . DIRECTORY_SEPARATOR . 'sess_' . $token);
    rmdir($directory);
}
