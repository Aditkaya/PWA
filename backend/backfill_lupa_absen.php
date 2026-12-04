<?php
if (PHP_SAPI !== 'cli') { http_response_code(403); exit('CLI only'); }
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/app/Services/MissedAttendanceBackfill.php';
$apply = in_array('--apply', $argv, true);
try {
    $result = \App\Services\MissedAttendanceBackfill::run(Database::getConnection(), $apply);
    echo ($apply ? 'Tersimpan' : 'Simulasi (belum disimpan)') . ': ' . json_encode($result) . PHP_EOL;
} catch (Throwable $e) {
    fwrite(STDERR, 'Pemulihan dibatalkan: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
