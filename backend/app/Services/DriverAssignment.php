<?php
namespace App\Services;

use PDO;

class DriverAssignment
{
    public static function names(PDO $pdo, array $identity): array
    {
        $names = [];
        foreach (['nama_lengkap', 'nama_panggilan'] as $field) {
            $name = trim($identity[$field] ?? '');
            if ($name === '') continue;
            // Check both name columns so another driver's nickname cannot grant
            // access to a different employee's assignments.
            $query = $pdo->prepare('SELECT id, pekerjaan FROM karyawans
                WHERE LOWER(TRIM(nama_lengkap)) = LOWER(?) OR LOWER(TRIM(nama_panggilan)) = LOWER(?)');
            $query->execute([$name, $name]);
            $ids = [];
            foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $candidate) {
                $job = strtoupper(preg_replace('/\s+/', ' ', trim($candidate['pekerjaan'] ?? '')));
                if (in_array($job, ['SUPIR TRUCK', 'SUPIR TRAILER'], true)) $ids[] = (int) $candidate['id'];
            }
            if (count($ids) === 1 && $ids[0] === (int) $identity['id']) $names[strtolower($name)] = $name;
        }
        return array_values($names);
    }

    public static function scope(array $names, string $prefix = ''): array
    {
        if (!$names) return ['1 = 0', []];
        $placeholders = implode(',', array_fill(0, count($names), 'LOWER(?)'));
        return ["(LOWER(TRIM({$prefix}supir)) IN ($placeholders) OR LOWER(TRIM({$prefix}supir2)) IN ($placeholders))",
            array_merge($names, $names)];
    }
}
