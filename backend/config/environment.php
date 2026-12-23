<?php

// Shared by the HTTP router and CLI diagnostics. Existing server variables win.
$envFile = __DIR__ . '/../.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
        [$key, $value] = explode('=', $line, 2);
        $key = trim($key);
        $value = trim($value);
        if (strlen($value) >= 2 && (($value[0] === '"' && substr($value, -1) === '"') || ($value[0] === "'" && substr($value, -1) === "'"))) {
            $value = substr($value, 1, -1);
        }
        if ($key !== '' && getenv($key) === false) putenv("$key=$value");
    }
}

// Production AYPSIS origin. An unset/blank value must not disable image downloads.
if (trim(getenv('AYPSIS_BASE_URL') ?: '') === '') {
    putenv('AYPSIS_BASE_URL=https://aypsis.ayp.co.id');
}
