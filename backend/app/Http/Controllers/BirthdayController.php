<?php
namespace App\Http\Controllers;

require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../Services/PwaSession.php';

use App\Services\PwaSession;
use Database;

class BirthdayController
{
    public function show(bool $preview = false): void
    {
        header('Cache-Control: no-store');
        try {
            $userId = PwaSession::userId();
            if (!$userId) {
                http_response_code(401);
                echo json_encode(['message' => 'Silakan login kembali.']);
                return;
            }
            $stmt = Database::getConnection()->prepare('SELECT k.nama_lengkap, k.tanggal_lahir, k.pekerjaan FROM users u LEFT JOIN karyawans k ON u.karyawan_id = k.id WHERE u.id = ?');
            $stmt->execute([$userId]);
            $employee = $stmt->fetch();
            $isIT = $employee && strtoupper(trim($employee['pekerjaan'] ?? '')) === 'IT';
            if ($preview && !$isIT) {
                http_response_code(403);
                echo json_encode(['message' => 'Pratinjau hanya tersedia untuk tim IT.']);
                return;
            }
            $today = new \DateTimeImmutable('now', new \DateTimeZone('Asia/Jakarta'));
            $birthDate = substr($employee['tanggal_lahir'] ?? '', 0, 10);
            $birth = \DateTimeImmutable::createFromFormat('!Y-m-d', $birthDate);
            $isBirthday = $birth && $birth->format('Y-m-d') === $birthDate && $birth->format('m-d') === $today->format('m-d');
            echo json_encode(['data' => [
                'date' => $today->format('Y-m-d'),
                'can_preview' => (bool) $isIT,
                'show' => $preview || (bool) $isBirthday,
                'name' => ($preview || $isBirthday) ? ($employee['nama_lengkap'] ?: 'Karyawan') : null,
                'preview' => $preview,
            ]]);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['message' => 'Kartu ulang tahun belum dapat dimuat.']);
        }
    }
}
