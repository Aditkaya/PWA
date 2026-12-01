<?php
namespace App\Services;

require_once __DIR__ . '/SuratJalanProgress.php';

use PDO;

class SuratJalanReceipt
{
    private const RECEIPTS = [
        'surat_jalans' => ['table' => 'tanda_terimas', 'foreign_key' => 'surat_jalan_id', 'soft_deletes' => true],
        'surat_jalan_bongkarans' => ['table' => 'tanda_terima_bongkarans', 'foreign_key' => 'surat_jalan_bongkaran_id', 'soft_deletes' => false],
    ];

    public static function synchronize(PDO $pdo, string $name, ?string $source = null, ?int $id = null): void
    {
        if ($source !== null && !isset(self::RECEIPTS[$source])) throw new \InvalidArgumentException('Jenis surat jalan tidak valid.');
        foreach (self::RECEIPTS as $table => $receipt) {
            if ($source !== null && $source !== $table) continue;
            $checkpoint = SuratJalanProgress::SOURCES[$table]['checkpoint'];
            $where = ' WHERE (LOWER(TRIM(s.supir)) = LOWER(?) OR LOWER(TRIM(s.supir2)) = LOWER(?))';
            $bindings = [$checkpoint, $name, $name, $checkpoint];
            if ($table === 'surat_jalans') $where .= ' AND COALESCE(s.is_supir_customer, 0) = 0';
            $where .= " AND COALESCE(s.status, '') <> ?
                AND LOWER(TRIM(REPLACE(COALESCE(s.status, ''), '_', ' '))) NOT IN ('cancelled', 'rejected', 'gate in', 'gate out')";
            if ($id !== null) {
                $where .= ' AND s.id = ?';
                $bindings[] = $id;
            }
            $where .= ' AND EXISTS (SELECT 1 FROM ' . $receipt['table'] . ' receipt WHERE receipt.' . $receipt['foreign_key'] . ' = s.id' .
                ($receipt['soft_deletes'] ? ' AND receipt.deleted_at IS NULL' : '') . ')';
            $statement = $pdo->prepare('UPDATE ' . $table . ' s SET status = ?, updated_at = NOW()' . $where);
            $statement->execute($bindings);
        }
    }
}
