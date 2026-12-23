<?php

namespace App\Services;

class AypsisImageMirror
{
    public static function baseUrl(): string
    {
        return rtrim(trim(getenv('AYPSIS_BASE_URL') ?: 'https://aypsis.ayp.co.id'), '/');
    }

    public static function normalizePath(string $uri): ?string
    {
        $path = rawurldecode(parse_url($uri, PHP_URL_PATH) ?: '');
        if (!preg_match('#^/(uploads|storage)/.+#', $path)
            || preg_match('#[\x00-\x1f\\\\]#', $path)
            || preg_match('#(^|/)\.{1,2}(/|$)#', $path)) return null;
        return $path;
    }

    public static function remoteUrl(string $path): string
    {
        return self::baseUrl() . implode('/', array_map('rawurlencode', explode('/', $path)));
    }

    public static function cacheFile(string $path, string $uploadsDir): string
    {
        $relative = str_starts_with($path, '/storage/')
            ? '_aypsis_storage/' . substr($path, strlen('/storage/'))
            : substr($path, strlen('/uploads/'));
        return rtrim($uploadsDir, '/\\') . '/' . $relative;
    }

    public static function fetch(string $url): array
    {
        $maxBytes = 20 * 1024 * 1024;
        if (function_exists('curl_init')) {
            $data = '';
            $curl = curl_init($url);
            curl_setopt_array($curl, [
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS => 3,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 15,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
                CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
                CURLOPT_USERAGENT => 'AYP-PWA-ImageMirror/1.0',
                CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$data, $maxBytes): int {
                    if (strlen($data) + strlen($chunk) > $maxBytes) return 0;
                    $data .= $chunk;
                    return strlen($chunk);
                },
            ]);
            $ok = curl_exec($curl);
            $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
            $error = $ok === false ? curl_error($curl) : '';
            curl_close($curl);
        } else {
            $context = stream_context_create(['http' => [
                'timeout' => 15, 'follow_location' => 1, 'max_redirects' => 3,
                'ignore_errors' => true, 'header' => "User-Agent: AYP-PWA-ImageMirror/1.0\r\n",
            ]]);
            $http_response_header = [];
            $data = @file_get_contents($url, false, $context, 0, $maxBytes + 1);
            $status = 0;
            foreach ($http_response_header as $header) {
                if (preg_match('#^HTTP/\S+\s+(\d+)#', $header, $match)) $status = (int) $match[1];
            }
            $error = $data === false ? (error_get_last()['message'] ?? 'Download failed') : '';
        }
        $valid = is_string($data) && strlen($data) <= $maxBytes && @getimagesizefromstring($data) !== false;
        return ['status' => $status, 'error' => $error, 'valid_image' => $valid, 'data' => $data];
    }

    public static function resolve(string $uri, string $uploadsDir, string $aypsisPublicDir): ?string
    {
        $path = self::normalizePath($uri);
        if ($path === null || !in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'])) return null;
        $target = self::cacheFile($path, $uploadsDir);
        if (is_file($target) && is_readable($target) && @getimagesize($target) !== false) return $target;
        $source = rtrim($aypsisPublicDir, '/\\') . $path;
        $remoteUrl = self::remoteUrl($path);
        $dir = dirname($target);
        if ((!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) || !is_writable($dir)) {
            self::log('cache_directory_not_writable', ['url' => $remoteUrl, 'directory' => $dir]);
            return null;
        }
        $rootReal = realpath($uploadsDir);
        $dirReal = realpath($dir);
        if (!$rootReal || !$dirReal || ($rootReal !== $dirReal && !str_starts_with($dirReal, $rootReal . DIRECTORY_SEPARATOR))) {
            self::log('invalid_cache_directory', ['directory' => $dir]);
            return null;
        }
        if (is_file($source) && is_readable($source) && @getimagesize($source) !== false) {
            $data = @file_get_contents($source);
        } else {
            $result = self::fetch($remoteUrl);
            if ($result['status'] !== 200 || $result['error'] !== '' || !$result['valid_image']) {
                self::log('download_failed', ['url' => $remoteUrl, 'http_status' => $result['status'], 'error' => $result['error'], 'valid_image' => $result['valid_image']]);
                return null;
            }
            $data = $result['data'];
        }
        // Write atomically so concurrent requests cannot read a partially downloaded image.
        $temp = @tempnam($dir, '.mirror-');
        if ($data === false || $temp === false || @file_put_contents($temp, $data) !== strlen($data) || !@chmod($temp, 0644) || !@rename($temp, $target)) {
            if ($temp !== false && is_file($temp)) @unlink($temp);
            self::log('cache_write_failed', ['url' => $remoteUrl, 'file' => $target, 'error' => error_get_last()['message'] ?? '']);
            return null;
        }
        return $target;
    }

    private static function log(string $event, array $details): void
    {
        error_log('[PWA image] ' . json_encode(['event' => $event] + $details, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
    }
}
