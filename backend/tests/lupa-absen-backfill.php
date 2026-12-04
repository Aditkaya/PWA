<?php
require_once __DIR__ . '/../app/Services/MissedAttendanceBackfill.php';
$pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec('CREATE TABLE karyawans (id INTEGER, nik TEXT)');
$pdo->exec("INSERT INTO karyawans VALUES (1, '1593')");
$pdo->exec('CREATE TABLE persetujuan_absensi_lupas (id INTEGER, karyawan_id INTEGER, tanggal TEXT, waktu TEXT, tipe_absen TEXT, alasan TEXT, status TEXT)');
$pdo->exec('CREATE TABLE absensis (id INTEGER PRIMARY KEY, karyawan_id INTEGER, nik TEXT, waktu TEXT, tipe TEXT, status TEXT, keterangan TEXT)');
$pdo->exec("INSERT INTO persetujuan_absensi_lupas VALUES
    (1, 1, '2026-12-02', '09:00:00', 'Check In', 'Lupa absen', 'approved'),
    (2, 1, '2026-12-02', '09:00:00', 'Check In', 'Duplikat', 'approved'),
    (3, 1, '2026-11-28', '08:00:00', 'Check In', 'Jaringan', 'approved'),
    (4, 1, '2026-12-03', '08:00:00', 'Check In', 'Pending', 'pending'),
    (5, 1, '2026-12-04', '08:00:00', 'Check In', 'Ditolak', 'rejected'),
    (6, 99, '2026-12-01', '08:00:00', 'Check In', 'Hilang', 'approved')");
$check = function ($ok) { if (!$ok) throw new RuntimeException('Backfill regression failed'); };
$dry = \App\Services\MissedAttendanceBackfill::run($pdo);
$check($dry === ['inserted' => 2, 'existing' => 1, 'invalid' => 1]);
$check((int)$pdo->query('SELECT COUNT(*) FROM absensis')->fetchColumn() === 0);
$check(\App\Services\MissedAttendanceBackfill::run($pdo, true) === $dry);
$check($pdo->query("SELECT waktu FROM absensis WHERE waktu LIKE '2026-11-28%'")->fetchColumn() === '2026-11-28 08:00:00');
$again = \App\Services\MissedAttendanceBackfill::run($pdo, true);
$check($again['inserted'] === 0 && $again['existing'] === 3);
$check((int)$pdo->query('SELECT COUNT(*) FROM absensis')->fetchColumn() === 2);
echo "Backfill simulation, original dates, pending/rejected exclusion, duplicates and repeated runs passed\n";
