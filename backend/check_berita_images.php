<?php
// Run on the PWA server: php backend/check_berita_images.php
// Optional: --mirror verifies download/write access as the current OS user.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/config/environment.php';
require __DIR__ . '/app/Services/AypsisImageMirror.php';
require __DIR__ . '/app/Http/Controllers/BeritaController.php';
use App\Services\AypsisImageMirror;

$uploads = getenv('PWA_BACKEND_UPLOADS_DIR') ?: __DIR__ . '/uploads';
$public = getenv('AYPSIS_PUBLIC_DIR') ?: '/var/www/aypsis/public';
define('UPLOAD_BASE_DIR', getenv('UPLOAD_BASE_DIR') ?: __DIR__);
define('AYPSIS_PUBLIC_DIR', $public);
echo 'AYPSIS_BASE_URL=' . AypsisImageMirror::baseUrl() . PHP_EOL;
echo 'PWA uploads=' . $uploads . PHP_EOL;
echo 'Uploads exists=' . (is_dir($uploads) ? 'yes' : 'no') . ', writable=' . (is_writable($uploads) ? 'yes' : 'no') . PHP_EOL;
$pdo = Database::getConnection();
$controller = (new ReflectionClass(App\Http\Controllers\BeritaController::class))->newInstanceWithoutConstructor();
$buildUrl = new ReflectionMethod($controller, 'buildImageUrl');
$buildUrl->setAccessible(true);
$rows = $pdo->query("SELECT id, judul, tipe, gambar FROM beritas WHERE gambar IS NOT NULL AND gambar <> '' ORDER BY id DESC LIMIT 10")->fetchAll();
$failed = 0;
foreach ($rows as $row) {
    $imageUrl = $buildUrl->invoke($controller, $row['gambar'], $row['tipe']);
    $path = AypsisImageMirror::normalizePath($imageUrl);
    $source = preg_match('#^https?://#i', $imageUrl) ? $imageUrl : ($path ? AypsisImageMirror::remoteUrl($path) : '');
    $result = $source !== '' ? AypsisImageMirror::fetch($source) : ['status' => 0, 'error' => 'Invalid image path', 'valid_image' => false];
    $report = $row + ['gambar_url' => $imageUrl, 'source_url' => $source, 'http_status' => $result['status'], 'valid_image' => $result['valid_image'], 'error' => $result['error']];
    if ($path) {
        $report['cache_file'] = AypsisImageMirror::cacheFile($path, $uploads);
        if (in_array('--mirror', $argv, true)) $report['mirror_file'] = AypsisImageMirror::resolve($imageUrl, $uploads, $public);
    }
    echo json_encode($report, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . PHP_EOL;
    if ($result['status'] !== 200 || !$result['valid_image'] || $result['error'] !== '') $failed++;
}
exit($failed ? 1 : 0);
