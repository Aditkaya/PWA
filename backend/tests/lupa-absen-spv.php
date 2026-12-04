<?php
require_once __DIR__ . '/../app/Http/Controllers/ApprovalController.php';

$pdo = new PDO('sqlite::memory:');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$pdo->exec('CREATE TABLE users (id INTEGER, karyawan_id INTEGER)');
$pdo->exec('CREATE TABLE karyawans (id INTEGER, nik TEXT, nama_lengkap TEXT, pekerjaan TEXT, nik_supervisor TEXT, supervisor TEXT)');
$pdo->exec("INSERT INTO users VALUES (1, 1)");
$pdo->exec("INSERT INTO karyawans VALUES (1, 'SPV', 'Supervisor', 'Operasional', NULL, NULL), (2, 'EMP', 'Karyawan', 'Staff', 'SPV', 'Supervisor')");
$pdo->exec('CREATE TABLE persetujuan_absensi_lupas (id INTEGER, karyawan_id INTEGER, tanggal TEXT, tipe_absen TEXT, waktu TEXT, alasan TEXT, status TEXT, approved_by_spv INTEGER)');
$pdo->exec('CREATE TABLE absensis (id INTEGER PRIMARY KEY, karyawan_id INTEGER, nik TEXT, waktu TEXT, tipe TEXT, status TEXT, keterangan TEXT)');
$property = new ReflectionProperty(Database::class, 'pdo');
$property->setAccessible(true);
$property->setValue(null, $pdo);
$controller = new \App\Http\Controllers\ApprovalController();
$run = function ($id, $status) use ($controller) {
    http_response_code(200);
    ob_start();
    $controller->updateStatus(['id' => $id, 'tipe' => 'Lupa Absen', 'status' => $status, 'user_id' => 1]);
    ob_end_clean();
    return http_response_code();
};
$add = function ($id, $time) use ($pdo) {
    $pdo->prepare("INSERT INTO persetujuan_absensi_lupas VALUES (?, 2, '2026-12-02', 'Check In', ?, 'Lupa absen', 'pending', NULL)")->execute([$id, $time]);
};
$assert = function ($condition) { if (!$condition) throw new RuntimeException('Lupa absen SPV regression failed'); };
$add(1, '09:00:00');
$assert($run(1, 'Disetujui') === 200);
$row = $pdo->query('SELECT * FROM absensis')->fetch();
$assert($row['waktu'] === '2026-12-02 09:00:00' && $row['tipe'] === 'masuk' && $row['status'] === 'Selesai');
$assert($pdo->query('SELECT status FROM persetujuan_absensi_lupas WHERE id = 1')->fetchColumn() === 'approved');
$add(2, '08:00:00');
$assert($run(2, 'Disetujui') === 200);
$assert((int)$pdo->query('SELECT COUNT(*) FROM absensis')->fetchColumn() === 1);
$assert($pdo->query('SELECT waktu FROM absensis')->fetchColumn() === '2026-12-02 08:00:00');
$add(3, '07:00:00');
$assert($run(3, 'Ditolak') === 200);
$assert($pdo->query('SELECT waktu FROM absensis')->fetchColumn() === '2026-12-02 08:00:00');
$add(4, '06:00:00');
$pdo->exec("CREATE TRIGGER fail_attendance BEFORE UPDATE ON absensis BEGIN SELECT RAISE(ABORT, 'Simulated storage failure'); END");
$assert($run(4, 'Disetujui') === 500);
$assert($pdo->query('SELECT status FROM persetujuan_absensi_lupas WHERE id = 4')->fetchColumn() === 'pending');
$assert(!$pdo->inTransaction());
echo "SPV approval insert, update, rejection and rollback checks passed\n";
