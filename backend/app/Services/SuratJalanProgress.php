<?php
namespace App\Services;

use PDO;

class SuratJalanProgress
{
    public const SOURCES = [
        'surat_jalans' => ['progress' => 'surat_jalan_driver_progress', 'checkpoint' => 'sudah_checkpoint'],
        'surat_jalan_bongkarans' => ['progress' => 'surat_jalan_bongkaran_driver_progress', 'checkpoint' => 'sudah masuk checkpoint'],
    ];

    public static function ensure(PDO $pdo): void
    {
        foreach (self::SOURCES as $source) {
        $pdo->exec('CREATE TABLE IF NOT EXISTS ' . $source['progress'] . ' (
            surat_jalan_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
            started_at DATETIME NOT NULL,
            started_by BIGINT UNSIGNED NOT NULL,
            completed_at DATETIME NULL,
            completed_by BIGINT UNSIGNED NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
        }
    }

    public static function needsCheckpoint(array $row): bool
    {
        $normalize = static fn($value) => strtolower(preg_replace('/[\s_-]+/', ' ', trim((string) $value)));
        $status = $normalize($row['status'] ?? '');
        $documentStatus = $normalize($row['status_surat_jalan'] ?? '');
        // tanggal_checkpoint can be populated before checkpoint in the source system.
        // Use its explicit workflow status, not the date, as the checkpoint marker.
        $checkpoint = in_array($status, ['checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint', 'gate in', 'gate out'], true)
            || in_array($documentStatus, ['checkpoint', 'sudah checkpoint', 'sudah masuk checkpoint'], true);
        $terminal = in_array($status, ['completed', 'cancelled', 'rejected'], true);
        return !$checkpoint && !$terminal;
    }

    public static function actions(array $row): array
    {
        $eligible = self::isApproved($row) && self::needsCheckpoint($row) && empty($row['completed_at']);
        return ['mulai' => $eligible && empty($row['started_at']),
            'selesai' => $eligible && !empty($row['started_at'])];
    }

    public static function isApproved(array $row): bool
    {
        $status = strtolower(preg_replace('/[\s_-]+/', ' ', trim((string) ($row['status'] ?? ''))));
        return in_array($status, ['approved', 'fully approved', 'active', 'belum masuk checkpoint', 'dalam perjalanan'], true);
    }

    public static function decorate(array $row): array
    {
        $row['needs_checkpoint'] = self::needsCheckpoint($row);
        $row['actions'] = self::actions($row);
        return $row;
    }
}
