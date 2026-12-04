<?php
namespace App\Services;

class MissedAttendanceBackfill {
    public static function run(\PDO $pdo, bool $apply = false): array {
        $map = [
            'check in' => ['masuk', 'check in', 'check_in'],
            'masuk' => ['masuk', 'check in', 'check_in'],
            'pulang' => ['pulang', 'keluar', 'check out', 'check_out'],
            'istirahat keluar' => ['istirahat_keluar', 'istirahat keluar', 'break out'],
            'istirahat masuk' => ['istirahat_masuk', 'istirahat masuk', 'break in'],
            'mulai lembur' => ['lembur_masuk', 'lembur masuk', 'mulai lembur', 'lembur'],
            'selesai lembur' => ['lembur_pulang', 'lembur pulang', 'selesai lembur', 'lembur keluar'],
        ];
        $result = ['inserted' => 0, 'existing' => 0, 'invalid' => 0];
        $pdo->beginTransaction();
        try {
            // Old SPV approvals are final in this workflow. Pending/rejected requests are excluded.
            $rows = $pdo->query("SELECT l.*, k.nik FROM persetujuan_absensi_lupas l
                LEFT JOIN karyawans k ON k.id = l.karyawan_id
                WHERE LOWER(TRIM(l.status)) IN ('approved', 'disetujui') ORDER BY l.id DESC")->fetchAll(\PDO::FETCH_ASSOC);
            foreach ($rows as $row) {
                $type = strtolower(str_replace('_', ' ', trim($row['tipe_absen'] ?? '')));
                $types = $map[$type] ?? null;
                $stamp = ($row['tanggal'] ?? '') . ' ' . ($row['waktu'] ?? '');
                $date = \DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $stamp);
                if (!$types || !$date || $date->format('Y-m-d H:i:s') !== $stamp || empty($row['nik'])) {
                    $result['invalid']++;
                    continue;
                }
                // Serialize concurrent runs for each employee on MySQL.
                if ($pdo->getAttribute(\PDO::ATTR_DRIVER_NAME) === 'mysql') {
                    $lock = $pdo->prepare('SELECT id FROM karyawans WHERE id = ? FOR UPDATE');
                    $lock->execute([$row['karyawan_id']]);
                }
                $slots = implode(',', array_fill(0, count($types), '?'));
                $check = $pdo->prepare("SELECT id FROM absensis WHERE karyawan_id = ? AND DATE(waktu) = ? AND LOWER(TRIM(tipe)) IN ($slots) LIMIT 1");
                $check->execute(array_merge([$row['karyawan_id'], $row['tanggal']], $types));
                if ($check->fetch()) { $result['existing']++; continue; }
                $insert = $pdo->prepare("INSERT INTO absensis (karyawan_id, nik, waktu, tipe, status, keterangan) VALUES (?, ?, ?, ?, 'Selesai', ?)");
                $insert->execute([$row['karyawan_id'], $row['nik'], $stamp, $types[0], $row['alasan']]);
                $result['inserted']++;
            }
            // Dry runs insert inside the transaction too, to check constraints and duplicates.
            if ($apply) $pdo->commit(); else $pdo->rollBack();
            return $result;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }
}
