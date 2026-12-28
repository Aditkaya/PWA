<?php
/** Run once before deploying the controller: php backend/add_nik_perencanaan_lemburs.php */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Jalankan migrasi melalui CLI.');
}

require_once __DIR__ . '/config/database.php';

try {
    $pdo = Database::getConnection();
    $column = $pdo->query("SHOW COLUMNS FROM perencanaan_lemburs LIKE 'nik'");
    if (!$column->fetch(PDO::FETCH_ASSOC)) {
        // Store as text to preserve leading zeroes in employee identifiers.
        $pdo->exec("ALTER TABLE perencanaan_lemburs ADD COLUMN nik VARCHAR(255) NULL AFTER karyawan_id");
        echo "Kolom nik ditambahkan ke perencanaan_lemburs.\n";
    }

    $updated = $pdo->exec("UPDATE perencanaan_lemburs p
        INNER JOIN karyawans k ON k.id = p.karyawan_id
        SET p.nik = k.nik
        WHERE (p.nik IS NULL OR p.nik = '') AND k.nik IS NOT NULL AND TRIM(k.nik) <> ''");
    echo "NIK diisi pada {$updated} data perencanaan lama.\n";
    $missing = $pdo->query("SELECT COUNT(*) FROM perencanaan_lemburs WHERE nik IS NULL OR TRIM(nik) = ''")->fetchColumn();
    echo "Data yang masih belum memiliki NIK: {$missing}.\n";
} catch (Throwable $e) {
    fwrite(STDERR, 'Migrasi gagal: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
