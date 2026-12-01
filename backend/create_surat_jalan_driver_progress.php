<?php
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/app/Services/SuratJalanProgress.php';
\App\Services\SuratJalanProgress::ensure(Database::getConnection());
echo "Tabel progres perjalanan supir siap digunakan.\n";
