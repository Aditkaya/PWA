<?php
require __DIR__ . '/../config/environment.php';
require __DIR__ . '/../app/Services/AypsisImageMirror.php';
require __DIR__ . '/../app/Http/Controllers/BeritaController.php';
use App\Services\AypsisImageMirror as Mirror;

function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
$root = sys_get_temp_dir() . '/pwa-berita-' . bin2hex(random_bytes(6));
mkdir($root, 0775, true);
ini_set('error_log', $root . '/errors.log');
try {
    check(Mirror::baseUrl() === 'https://aypsis.ayp.co.id', 'Expected production default');
    check(Mirror::normalizePath('/uploads/../secret.png') === null, 'Reject traversal');
    check(Mirror::normalizePath('/uploads/%2e%2e/secret.png') === null, 'Reject encoded traversal');
    check(Mirror::normalizePath('/storage/test%20image.png') === '/storage/test image.png', 'Decode file names');
    $image = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=');
    mkdir($root . '/source/uploads/pamflet', 0775, true);
    file_put_contents($root . '/source/uploads/pamflet/test image.png', $image);
    $file = Mirror::resolve('/uploads/pamflet/test%20image.png', $root . '/cache', $root . '/source');
    check($file !== null && file_get_contents($file) === $image, 'Filesystem mirror writes complete image');
    check(Mirror::resolve('/uploads/pamflet/test%20image.png', $root . '/cache', $root . '/missing') === $file, 'Cached image reused');
    file_put_contents($root . '/not-a-directory', 'blocked');
    check(Mirror::resolve('/uploads/test.png', $root . '/not-a-directory', $root . '/source') === null, 'Failed write not reported as success');
    check(str_contains(file_get_contents($root . '/errors.log'), 'cache_directory_not_writable'), 'Write failure logged');
    $controller = (new ReflectionClass(App\Http\Controllers\BeritaController::class))->newInstanceWithoutConstructor();
    $method = new ReflectionMethod($controller, 'buildImageUrl');
    $method->setAccessible(true);
    check($method->invoke($controller, 'uploads/pamflet/test image.png') === 'https://aypsis.ayp.co.id/uploads/pamflet/test%20image.png', 'API URL encodes spaces');
    check($method->invoke($controller, 'uploads/pamflet/test%20image.png') === 'https://aypsis.ayp.co.id/uploads/pamflet/test%20image.png', 'No double encoding');
    check($method->invoke($controller, 'https://aypsis.ayp.co.id/storage/test.png') === 'https://aypsis.ayp.co.id/storage/test.png', 'AYPSIS absolute URL preserved');
    check($method->invoke($controller, 'https://example.com/test.png') === 'https://example.com/test.png', 'External URLs preserved');
    check($method->invoke($controller, 'missing pamflet.png', 'pamflet') === 'https://aypsis.ayp.co.id/uploads/pamflet/missing%20pamflet.png', 'Legacy pamflet filename uses correct folder');
    check($method->invoke($controller, 'https://pwa.ayp.co.id/uploads/pamflet/old.png') === 'https://aypsis.ayp.co.id/uploads/pamflet/old.png', 'Legacy absolute PWA URLs repaired');
    check($method->invoke($controller, '/uploads/berita/old.jpg', 'berita') === 'https://aypsis.ayp.co.id/uploads/berita/old.jpg', 'Old berita relative paths repaired');
    check($method->invoke($controller, 'pamflet/old.png', 'pamflet') === 'https://aypsis.ayp.co.id/uploads/pamflet/old.png', 'Legacy folder prefix preserved');
    check($method->invoke($controller, 'uploads/pamflet/pamflet_1797994381_6b2b378d878bb.png', 'pamflet') === 'https://aypsis.ayp.co.id/uploads/pamflet/pamflet_1797994381_6b2b378d878bb.png', 'Reported production image uses AYPSIS');

    if (isset($argv[1])) {
        putenv('AYPSIS_BASE_URL=' . $argv[1]);
        $download = Mirror::resolve('/uploads/pamflet/test.png', $root . '/http-cache', $root . '/missing');
        check($download !== null && @getimagesize($download) !== false, 'HTTP download and save');
        check(Mirror::resolve('/storage/test.png', $root . '/http-cache', $root . '/missing') !== null, 'Laravel storage downloaded');
        check(Mirror::resolve('/uploads/missing.png', $root . '/http-cache', $root . '/missing') === null, 'HTTP 404 rejected');
        check(Mirror::resolve('/uploads/html.png', $root . '/http-cache', $root . '/missing') === null, 'HTTP 200 HTML rejected');
        check(Mirror::resolve('/uploads/redirect.png', $root . '/http-cache', $root . '/missing') === null, 'Redirect to HTML rejected');
        $log = file_get_contents($root . '/errors.log');
        check(str_contains($log, '"http_status":404') && str_contains($log, 'download_failed'), 'HTTP status and error logged');
    }
    echo "Berita image checks passed\n";
} finally {
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) {
        $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    }
    rmdir($root);
}
