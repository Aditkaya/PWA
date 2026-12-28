<?php
// Isolated database: never connects to the application's configured database.
class Database {
    public static PDO $pdo;
    public static function getConnection(): PDO { return self::$pdo; }
}

require_once __DIR__ . '/../app/Http/Controllers/PerencanaanLemburController.php';

// Overtime validation needs no attendance processing for these new plans.
class PlanningTestPDO extends PDO {
    public function prepare(string $query, array $options = []): PDOStatement|false {
        if (stripos($query, 'FROM absensis') !== false) {
            $bindings = str_repeat(' AND ? IS NULL', substr_count($query, '?'));
            return parent::prepare('SELECT NULL AS id WHERE 1 = 0' . $bindings);
        }
        return parent::prepare($query, $options);
    }
}

$pdo = new PlanningTestPDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
Database::$pdo = $pdo;
$pdo->sqliteCreateFunction('NOW', fn() => '2026-12-28 12:00:00');
$pdo->exec('CREATE TABLE karyawans (id INTEGER PRIMARY KEY, nik TEXT, nama_lengkap TEXT, pekerjaan TEXT)');
$pdo->exec('CREATE TABLE perencanaan_lemburs (id INTEGER PRIMARY KEY, karyawan_id INTEGER, nik TEXT, tanggal TEXT, jam_mulai TEXT, jam_selesai TEXT, keterangan TEXT, created_by INTEGER, created_at TEXT, updated_at TEXT)');
$pdo->exec("INSERT INTO karyawans VALUES (1, '00123', 'A', 'Staff'), (2, '00987', 'B', 'Staff'), (3, '', 'C', 'Staff')");
$controller = new \App\Http\Controllers\PerencanaanLemburController();
$check = function ($condition, $message) {
    if (!$condition) throw new RuntimeException($message);
};
$request = ['user_id' => 10, 'tanggal' => '2026-12-28', 'jam_mulai' => '17:00', 'jam_selesai' => '19:00', 'keterangan' => 'Test', 'karyawan_ids' => [1, 2], 'nik' => 'FORGED'];
ob_start();
$controller->store($request);
$response = json_decode(ob_get_clean(), true);
$check(($response['message'] ?? '') === 'Perencanaan lembur berhasil disimpan', 'Creation failed');
$check($pdo->query('SELECT nik FROM perencanaan_lemburs ORDER BY id')->fetchAll(PDO::FETCH_COLUMN) === ['00123', '00987'], 'NIK must come from each employee and retain leading zeroes');

foreach ([3, 999] as $invalidId) {
    $request['karyawan_ids'] = [1, $invalidId];
    ob_start();
    $controller->store($request);
    ob_end_clean();
    $check(http_response_code() === 422, 'Missing employee or NIK must be rejected');
    $check((int)$pdo->query('SELECT COUNT(*) FROM perencanaan_lemburs')->fetchColumn() === 2, 'Partial batch must roll back');
}

$pdo->exec("UPDATE karyawans SET nik = 'CHANGED' WHERE id = 1");
ob_start();
$controller->getHistory(['user_id' => 10]);
$history = json_decode(ob_get_clean(), true);
$saved = array_column($history['data'], 'nik', 'karyawan_id');
$check($saved[1] === '00123', 'History must retain the stored NIK');
echo "Passed: employee NIK, leading zeroes, untrusted input, batch rollback, stored history.\n";
