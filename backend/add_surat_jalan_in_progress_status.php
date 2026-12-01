<?php
require_once __DIR__ . '/config/database.php';

$pdo = Database::getConnection();
foreach (['surat_jalans', 'surat_jalan_bongkarans'] as $table) {
$column = $pdo->query("SHOW FULL COLUMNS FROM $table LIKE 'status'")->fetch(PDO::FETCH_ASSOC);
if (!$column || !str_starts_with(strtolower($column['Type']), 'enum(')) {
    throw new RuntimeException("Kolom $table.status harus bertipe ENUM.");
}
if (str_contains($column['Type'], "'dalam perjalanan'")) {
    echo "Status dalam perjalanan sudah tersedia pada $table.\n";
    continue;
}
// Append to the enum to preserve the indexes of every existing status.
$type = substr($column['Type'], 0, -1) . ",'dalam perjalanan')";
$null = $column['Null'] === 'YES' ? ' NULL' : ' NOT NULL';
$default = $column['Default'] !== null ? ' DEFAULT ' . $pdo->quote($column['Default'])
    : ($column['Null'] === 'YES' ? ' DEFAULT NULL' : '');
$collation = $column['Collation'] ?? '';
if (!preg_match('/^[a-zA-Z0-9_]+$/D', $collation)) throw new RuntimeException('Collation kolom tidak valid.');
$pdo->exec('ALTER TABLE ' . $table . ' MODIFY COLUMN status ' . $type . ' COLLATE ' . $collation . $null . $default .
    ' COMMENT ' . $pdo->quote($column['Comment'] ?? ''));
echo "Status dalam perjalanan berhasil ditambahkan ke $table.status.\n";
}
