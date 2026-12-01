<?php
require_once __DIR__ . '/../app/Http/Controllers/SuratJalanController.php';

use App\Services\SuratJalanProgress;
use App\Services\PwaSession;
use App\Http\Controllers\SuratJalanController;

function progressAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
foreach (['draft', 'pending', 'rejected', '', null] as $status) {
    progressAssert(SuratJalanProgress::actions(['status' => $status]) === ['mulai' => false, 'selesai' => false], 'Unapproved document allows start');
}
foreach (['sudah_checkpoint', 'Checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint', 'gate in', 'gate out'] as $status) {
    foreach ([null, '2026-12-01 08:00:00'] as $started) {
        progressAssert(SuratJalanProgress::actions(['status' => $status, 'started_at' => $started]) === ['mulai' => false, 'selesai' => false], 'Checkpoint enabled actions');
    }
}
progressAssert(SuratJalanProgress::actions(['status' => 'active', 'status_surat_jalan' => 'Checkpoint']) === ['mulai' => false, 'selesai' => false], 'Document checkpoint ignored');
progressAssert(SuratJalanProgress::actions(['status' => 'belum masuk checkpoint', 'tanggal_checkpoint' => '2026-12-01']) === ['mulai' => true, 'selesai' => false], 'Pre-checkpoint date incorrectly locks actions');
progressAssert(SuratJalanProgress::actions(['status' => 'active', 'started_at' => '2026-12-01 08:00:00']) === ['mulai' => false, 'selesai' => true], 'Started journey cannot finish');
foreach (['completed', 'cancelled', 'rejected'] as $status) progressAssert(SuratJalanProgress::actions(['status' => $status]) === ['mulai' => false, 'selesai' => false], 'Terminal status enabled');
progressAssert(SuratJalanProgress::actions(['status' => 'active', 'started_at' => '2026-12-01', 'completed_at' => '2026-12-02']) === ['mulai' => false, 'selesai' => false], 'Finished journey can restart');

// Temporary tables shadow the business tables on this connection only.
// Tests exercise the real controller without modifying actual surat jalan records.
$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pwa-progress-test-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
session_save_path($directory);
$token = null;
$pdo = null;
ob_start();
function progressRequest(int $id, string $action, string $source = 'surat_jalans'): array {
    http_response_code(200);
    ob_start();
    (new SuratJalanController())->progress($id, ['action' => $action, 'source' => $source]);
    return [http_response_code(), json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)];
}
try {
    unset($_SERVER['HTTP_AUTHORIZATION']);
    [$code] = progressRequest(1, 'mulai');
    progressAssert($code === 401, 'Unauthenticated mutation accepted');
    $pdo = Database::getConnection();
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terimas (surat_jalan_id BIGINT, deleted_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE tanda_terima_bongkarans (surat_jalan_bongkaran_id BIGINT)');
    $identity = $pdo->query("SELECT u.id, k.nama_lengkap FROM users u JOIN karyawans k ON k.id = u.karyawan_id
        WHERE u.status = 'approved' AND UPPER(TRIM(k.pekerjaan)) IN ('SUPIR TRUCK','SUPIR TRAILER')
        AND (SELECT COUNT(*) FROM karyawans other WHERE LOWER(TRIM(other.nama_lengkap)) = LOWER(TRIM(k.nama_lengkap))) = 1 LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    progressAssert((bool) $identity, 'No approved unique driver for test');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalans (id BIGINT UNSIGNED PRIMARY KEY, supir VARCHAR(255), supir2 VARCHAR(255), status VARCHAR(255), status_surat_jalan VARCHAR(255), is_supir_customer TINYINT DEFAULT 0, updated_at DATETIME NULL, tanggal_berangkat DATE NULL, waktu_berangkat DATETIME NULL) ENGINE=InnoDB');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_driver_progress (surat_jalan_id BIGINT UNSIGNED PRIMARY KEY, started_at DATETIME NOT NULL, started_by BIGINT UNSIGNED NOT NULL, completed_at DATETIME NULL, completed_by BIGINT UNSIGNED NULL) ENGINE=InnoDB');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_bongkarans LIKE surat_jalans');
    $pdo->exec('CREATE TEMPORARY TABLE surat_jalan_bongkaran_driver_progress LIKE surat_jalan_driver_progress');
    $insert = $pdo->prepare('INSERT INTO surat_jalans (id, supir, supir2, status) VALUES (?, ?, ?, ?)');
    $insert->execute([1, $identity['nama_lengkap'], null, 'belum masuk checkpoint']);
    $insert->execute([2, 'FOREIGN-DRIVER-FIXTURE', null, 'active']);
    $insert->execute([3, $identity['nama_lengkap'], null, 'sudah_checkpoint']);
    $insert->execute([4, 'FOREIGN-DRIVER-FIXTURE', $identity['nama_lengkap'], 'active']);
    $insert->execute([9, $identity['nama_lengkap'], null, 'draft']);
    $insertBongkaran = $pdo->prepare('INSERT INTO surat_jalan_bongkarans (id, supir, supir2, status) VALUES (?, ?, ?, ?)');
    $insertBongkaran->execute([1, 'FOREIGN-DRIVER-FIXTURE', $identity['nama_lengkap'], 'active']);
    $insertBongkaran->execute([2, 'FOREIGN-DRIVER-FIXTURE', null, 'active']);
    $insertBongkaran->execute([3, $identity['nama_lengkap'], null, 'sudah masuk checkpoint']);
    $token = PwaSession::issue($identity['id']);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    [$code] = progressRequest(9, 'mulai');
    progressAssert($code === 409, 'Unapproved document started through API');
    [$code] = progressRequest(1, 'selesai');
    progressAssert($code === 409, 'Finish before start accepted');
    [$code, $body] = progressRequest(1, 'mulai');
    progressAssert($code === 200 && !empty($body['data']['started_at']) && $body['data']['actions']['selesai'], 'Start failed');
    progressAssert($body['data']['status'] === 'dalam perjalanan', 'Start response status incorrect');
    $departed = $body['data']['waktu_berangkat'];
    progressAssert($body['data']['tanggal_berangkat'] === $pdo->query('SELECT CURDATE()')->fetchColumn() && !empty($departed), 'Start did not record departure date/time');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 1')->fetchColumn() === 'dalam perjalanan', 'Start did not update source status');
    [$code] = progressRequest(1, 'mulai');
    progressAssert($code === 409, 'Duplicate start accepted');
    [$code, $body] = progressRequest(1, 'selesai');
    progressAssert($code === 200 && !empty($body['data']['completed_at']), 'Finish failed');
    progressAssert($body['data']['status'] === 'sudah_checkpoint', 'Finish response status incorrect');
    progressAssert($body['data']['waktu_berangkat'] === $departed, 'Finish overwrote departure time');
    progressAssert($body['data']['actions'] === ['mulai' => false, 'selesai' => false], 'Finished checkpoint still allows actions');
    [$code] = progressRequest(1, 'selesai');
    progressAssert($code === 409, 'Duplicate finish accepted');
    [$code] = progressRequest(2, 'mulai');
    progressAssert($code === 404, 'Foreign surat jalan updated');
    [$code] = progressRequest(3, 'mulai');
    progressAssert($code === 409, 'Checkpoint surat jalan updated');
    [$code] = progressRequest(4, 'mulai');
    progressAssert($code === 200, 'Second driver cannot start');
    $pdo->exec("UPDATE surat_jalans SET status = 'sudah_checkpoint' WHERE id = 4");
    [$code] = progressRequest(4, 'selesai');
    progressAssert($code === 409, 'Checkpoint after start failed to lock finish');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 1')->fetchColumn() === 'sudah_checkpoint', 'Finish did not update source status');
    [$code] = progressRequest(1, 'invalid');
    progressAssert($code === 400, 'Invalid action accepted');
    [$code] = progressRequest(1, 'mulai', 'untrusted_table');
    progressAssert($code === 400, 'Unknown source accepted');
    [$code] = progressRequest(1, 'mulai', 'surat_jalan_bongkarans');
    progressAssert($code === 200, 'Bongkaran with overlapping ID cannot start independently');
    progressAssert((int) $pdo->query('SELECT COUNT(*) FROM surat_jalan_bongkarans WHERE id = 1 AND tanggal_berangkat = CURDATE() AND waktu_berangkat IS NOT NULL')->fetchColumn() === 1, 'Bongkaran departure not recorded');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 1')->fetchColumn() === 'sudah_checkpoint', 'Bongkaran updated regular document');
    [$code, $body] = progressRequest(1, 'selesai', 'surat_jalan_bongkarans');
    progressAssert($code === 200 && $body['data']['status'] === 'sudah masuk checkpoint', 'Bongkaran finish status incorrect');
    progressAssert($body['data']['actions'] === ['mulai' => false, 'selesai' => false], 'Bongkaran checkpoint allows actions');
    progressAssert((int) $pdo->query('SELECT COUNT(*) FROM surat_jalan_bongkaran_driver_progress WHERE surat_jalan_id = 1 AND completed_at IS NOT NULL')->fetchColumn() === 1, 'Bongkaran progress not recorded separately');
    [$code] = progressRequest(2, 'mulai', 'surat_jalan_bongkarans');
    progressAssert($code === 404, 'Foreign bongkaran accepted');
    [$code] = progressRequest(3, 'mulai', 'surat_jalan_bongkarans');
    progressAssert($code === 409, 'Bongkaran checkpoint accepted');
    // Receipt existence must synchronize the source status, including a receipt
    // arriving after start, without touching a different driver's document.
    $insert->execute([5, $identity['nama_lengkap'], null, 'active']);
    $insert->execute([6, $identity['nama_lengkap'], null, 'active']);
    $insertBongkaran->execute([5, $identity['nama_lengkap'], null, 'active']);
    $pdo->exec('INSERT INTO tanda_terimas VALUES (5, NULL), (6, NOW()), (2, NULL)');
    [$code] = progressRequest(5, 'mulai');
    progressAssert($code === 409, 'Receipt allowed start');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 5')->fetchColumn() === 'sudah_checkpoint', 'Blocked start rolled back receipt sync');
    [$code] = progressRequest(6, 'mulai');
    progressAssert($code === 200, 'Deleted receipt blocked start');
    [$code] = progressRequest(5, 'mulai', 'surat_jalan_bongkarans');
    progressAssert($code === 200, 'Receipt crossed source boundary');
    $pdo->exec('INSERT INTO tanda_terima_bongkarans VALUES (5)');
    [$code] = progressRequest(5, 'selesai', 'surat_jalan_bongkarans');
    progressAssert($code === 409, 'Receipt arriving after start allowed finish');
    progressAssert($pdo->query('SELECT status FROM surat_jalan_bongkarans WHERE id = 5')->fetchColumn() === 'sudah masuk checkpoint', 'Bongkaran receipt status not persisted');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 2')->fetchColumn() === 'active', 'Foreign receipt synchronized outside driver scope');
    $insert->execute([7, $identity['nama_lengkap'], null, 'active']);
    $insertBongkaran->execute([7, $identity['nama_lengkap'], null, 'active']);
    $insertBongkaran->execute([8, $identity['nama_lengkap'], null, 'gate in']);
    $pdo->exec('INSERT INTO tanda_terimas VALUES (7, NULL)');
    $pdo->exec('INSERT INTO tanda_terima_bongkarans VALUES (7), (8)');
    \App\Services\SuratJalanReceipt::synchronize($pdo, $identity['nama_lengkap'], 'surat_jalans');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 7')->fetchColumn() === 'sudah_checkpoint', 'Regular list sync missing receipt');
    progressAssert($pdo->query('SELECT status FROM surat_jalan_bongkarans WHERE id = 7')->fetchColumn() === 'active', 'Source filter synchronized another tab');
    \App\Services\SuratJalanReceipt::synchronize($pdo, $identity['nama_lengkap']);
    progressAssert($pdo->query('SELECT status FROM surat_jalan_bongkarans WHERE id = 7')->fetchColumn() === 'sudah masuk checkpoint', 'Bongkaran list sync missing receipt');
    progressAssert($pdo->query('SELECT status FROM surat_jalan_bongkarans WHERE id = 8')->fetchColumn() === 'gate in', 'Receipt regressed a later gate status');
    progressAssert($pdo->query('SELECT status FROM surat_jalans WHERE id = 2')->fetchColumn() === 'active', 'List sync updated foreign document');
    ob_end_clean();
    echo "Progress tests passed: checkpoint rules, transitions, duplicate actions, ownership, second driver, changed checkpoint, source status updates.\n";
} finally {
    if ($pdo) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS surat_jalan_driver_progress');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS surat_jalans');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS surat_jalan_bongkaran_driver_progress');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS surat_jalan_bongkarans');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS tanda_terimas');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS tanda_terima_bongkarans');
    }
    if ($token && is_file($directory . DIRECTORY_SEPARATOR . 'sess_' . $token)) unlink($directory . DIRECTORY_SEPARATOR . 'sess_' . $token);
    rmdir($directory);
}
