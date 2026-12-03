<?php
// Exercise the actual SELECT expression against MySQL without changing records.
require_once __DIR__ . '/../config/database.php';
$controller = file_get_contents(__DIR__ . '/../app/Http/Controllers/ApprovalController.php');
if (!preg_match('/CASE\s+WHEN p\.lampiran IS NULL.*?END as lampiran/s', $controller, $match)) {
    throw new RuntimeException('Approval attachment expression not found');
}
$statement = Database::getConnection()->prepare('SELECT ' . $match[0] . ' FROM (SELECT ? AS lampiran) p');
$cases = [
    [null, null],
    ['', null],
    ['izin-lampiran/bukti.jpg', '/storage/izin-lampiran/bukti.jpg'],
    ['/izin-lampiran/bukti.jpg', '/storage/izin-lampiran/bukti.jpg'],
    ['uploads/surat_sakit/bukti.jpg', '/uploads/surat_sakit/bukti.jpg'],
    ['/uploads/surat_sakit/bukti.jpg', '/uploads/surat_sakit/bukti.jpg'],
    ['/storage/izin-lampiran/bukti.jpg', '/storage/izin-lampiran/bukti.jpg'],
    ['https://example.com/bukti.jpg', 'https://example.com/bukti.jpg'],
];
foreach ($cases as [$input, $expected]) {
    $statement->execute([$input]);
    if ($statement->fetchColumn() !== $expected) {
        throw new RuntimeException('Incorrect attachment URL for ' . var_export($input, true));
    }
}
echo count($cases) . " approval attachment cases passed.\n";
