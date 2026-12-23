<?php

namespace App\Http\Controllers;

require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../../config/environment.php';
require_once __DIR__ . '/../../Services/AypsisImageMirror.php';

use PDO;

class BeritaController
{
    private PDO $pdo;

    public function __construct()
    {
        $this->pdo = \Database::getConnection();
    }

    /**
     * GET /api/berita — Daftar berita & pamflet aktif yang sudah dipublish
     */
    public function index(array $params = []): void
    {
        try {
            $rawTipe = isset($params['tipe']) ? strtolower(trim($params['tipe'])) : null;
            $tipe    = in_array($rawTipe, ['berita', 'pamflet']) ? $rawTipe : null;
            $limit   = min((int)($params['limit']  ?? 20), 50);
            $offset  = max((int)($params['offset'] ?? 0), 0);
            $departemen = isset($params['departemen']) ? trim($params['departemen']) : null;

            $where = "(b.is_active = 1 OR b.is_active IS NULL) AND (b.published_at IS NULL OR b.published_at <= NOW())";
            $bindings = [];
            if ($tipe) {
                $where .= " AND LOWER(TRIM(b.tipe)) = :tipe";
                $bindings[':tipe'] = $tipe;
            }
            if ($departemen) {
                $where .= " AND (b.target_departemen IS NULL OR b.target_departemen = '' OR b.target_departemen = '[]' OR JSON_CONTAINS(b.target_departemen, :dept_json))";
                $bindings[':dept_json'] = json_encode($departemen);
            }

            $sql = "SELECT b.id, b.judul, b.konten, b.target_departemen, b.kecepatan_teks, b.tipe, b.gambar, b.pinned,
                           b.published_at, b.created_at, u.username AS created_by_name
                    FROM beritas b
                    LEFT JOIN users u ON b.created_by = u.id
                    WHERE {$where}
                    ORDER BY b.pinned DESC, b.published_at DESC, b.created_at DESC
                    LIMIT :limit OFFSET :offset";

            $stmt = $this->pdo->prepare($sql);
            foreach ($bindings as $k => $v) { $stmt->bindValue($k, $v); }
            $stmt->bindValue(':limit',  $limit,  PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();
            $beritas = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fallback: Jika mencari pamflet dan hasilnya kosong, ambil berita apa saja yang memiliki gambar
            if ($tipe === 'pamflet' && empty($beritas)) {
                $fallbackSql = "SELECT b.id, b.judul, b.konten, b.kecepatan_teks, b.tipe, b.gambar, b.pinned,
                                       b.published_at, b.created_at, u.username AS created_by_name
                                FROM beritas b
                                LEFT JOIN users u ON b.created_by = u.id
                                WHERE (b.is_active = 1 OR b.is_active IS NULL)
                                  AND (b.published_at IS NULL OR b.published_at <= NOW())
                                  AND b.gambar IS NOT NULL AND b.gambar != ''
                                ORDER BY b.pinned DESC, b.published_at DESC, b.created_at DESC
                                LIMIT :limit OFFSET :offset";
                $fallbackStmt = $this->pdo->prepare($fallbackSql);
                $fallbackStmt->bindValue(':limit',  $limit,  PDO::PARAM_INT);
                $fallbackStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
                $fallbackStmt->execute();
                $beritas = $fallbackStmt->fetchAll(PDO::FETCH_ASSOC);
            }

            foreach ($beritas as &$item) {
                $item['gambar_url'] = !empty($item['gambar']) ? $this->buildImageUrl($item['gambar'], $item['tipe'] ?? null) : null;
                $item['konten_singkat'] = mb_substr(strip_tags((string)$item['konten']), 0, 120);
            }
            unset($item);

            $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM beritas b WHERE {$where}");
            foreach ($bindings as $k => $v) { $countStmt->bindValue($k, $v); }
            $countStmt->execute();
            $total = (int)$countStmt->fetchColumn();

            http_response_code(200);
            echo json_encode(['success' => true, 'data' => $beritas,
                'meta' => ['total' => $total, 'limit' => $limit, 'offset' => $offset]]);
        } catch (\Exception $e) {
            error_log('BeritaController::index ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['success' => false, 'message' => 'Terjadi kesalahan pada server']);
        }
    }

    /**
     * GET /api/berita/{id} — Detail satu berita
     */
    public function show(int $id): void
    {
        try {
            $stmt = $this->pdo->prepare(
                "SELECT b.id, b.judul, b.konten, b.target_departemen, b.kecepatan_teks, b.tipe, b.gambar, b.pinned,
                        b.published_at, b.created_at, u.username AS created_by_name
                 FROM beritas b
                 LEFT JOIN users u ON b.created_by = u.id
                 WHERE b.id = :id AND (b.is_active = 1 OR b.is_active IS NULL)
                   AND (b.published_at IS NULL OR b.published_at <= NOW())"
            );
            $stmt->execute([':id' => $id]);
            $berita = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$berita) {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Berita tidak ditemukan']);
                return;
            }

            $berita['gambar_url'] = !empty($berita['gambar']) ? $this->buildImageUrl($berita['gambar'], $berita['tipe'] ?? null) : null;

            http_response_code(200);
            echo json_encode(['success' => true, 'data' => $berita]);
        } catch (\Exception $e) {
            error_log('BeritaController::show ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['success' => false, 'message' => 'Terjadi kesalahan pada server']);
        }
    }

    private function buildImageUrl(string $path, ?string $type = null): string
    {
        $path = trim($path);
        if (empty($path)) {
            return '';
        }

        // Known AYPSIS URLs use the PWA mirror too; other origins remain unchanged.
        if (preg_match('#^https?://#i', $path)) {
            if (strcasecmp((string) parse_url($path, PHP_URL_HOST), (string) parse_url(\App\Services\AypsisImageMirror::baseUrl(), PHP_URL_HOST)) !== 0) return $path;
            $path = parse_url($path, PHP_URL_PATH) ?: '';
        }

        $cleanPath = ltrim(rawurldecode($path), '/');
        $encode = static fn(string $value): string => implode('/', array_map('rawurlencode', explode('/', $value)));

        $uploadBaseDir = defined('UPLOAD_BASE_DIR') ? rtrim(UPLOAD_BASE_DIR, '/') : null;
        $aypsisPubDir  = defined('AYPSIS_PUBLIC_DIR') ? rtrim(AYPSIS_PUBLIC_DIR, '/') : '/var/www/aypsis/public';

        // Kumpulkan semua base directory yang perlu dicek (unik)
        $baseDirs = array_unique(array_filter([$uploadBaseDir, $aypsisPubDir]));

        // Jika path sudah ada prefix uploads/ atau storage/,
        // selalu kembalikan sebagai path relatif.
        // Lazy mirror di api.php akan otomatis fetch dari AYPSIS_BASE_URL
        // jika file belum ada secara lokal di PWA_BACKEND_UPLOADS_DIR.
        if (str_starts_with($cleanPath, 'uploads/') || str_starts_with($cleanPath, 'storage/')) {
            return $encode('/' . $cleanPath);
        }

        // Jika path hanya nama file atau subfolder tanpa prefix,
        // coba berbagai direktori upload yang umum
        $candidates = [
            'uploads/pamflet/' . $cleanPath,
            'uploads/berita/'  . $cleanPath,
            'uploads/'         . $cleanPath,
            'storage/'         . $cleanPath,
        ];

        foreach ($baseDirs as $base) {
            foreach ($candidates as $candidate) {
                if (file_exists($base . '/' . $candidate)) {
                    return $encode('/' . $candidate);
                }
            }
        }

        // Legacy filename-only values must use the content's own upload folder.
        $folder = strtolower(trim($type ?? '')) === 'pamflet' ? 'pamflet' : 'berita';
        return $encode('/uploads/' . $folder . '/' . $cleanPath);
    }
}
