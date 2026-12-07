<?php
// Temporary tables shadow real tables; no employee or account records are changed.
require_once __DIR__ . '/../app/Http/Controllers/Auth/RegisterController.php';
require_once __DIR__ . '/../app/Http/Controllers/Auth/LoginController.php';
require_once __DIR__ . '/../app/Http/Controllers/KaryawanController.php';
session_save_path(__DIR__);
register_shutdown_function(function () {
    $id = session_id();
    if ($id && is_file(__DIR__ . '/sess_' . $id)) unlink(__DIR__ . '/sess_' . $id);
});
$db = new PDO('mysql:host=127.0.0.1;dbname=aypsis;charset=utf8mb4', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
foreach (['users', 'karyawans', 'karyawan_tidak_tetaps'] as $table) {
    $schema = $db->query("SHOW CREATE TABLE `$table`")->fetch(PDO::FETCH_NUM)[1];
    $schema = preg_replace('/^CREATE TABLE/', 'CREATE TEMPORARY TABLE', $schema);
    $schema = preg_replace('/,?\n\s*CONSTRAINT[^\n]+/', '', $schema);
    $db->exec($schema);
}
$db->exec("INSERT INTO karyawans (id, nik, nama_lengkap, nama_panggilan, status) VALUES (1, 'TEST-T', 'Test Tetap', 'tetap', 'active')");
$db->exec("INSERT INTO karyawan_tidak_tetaps (id, nik, nama_lengkap, nama_panggilan, pekerjaan) VALUES (1, 'TEST-TT', 'Test Tidak Tetap', 'temporer', 'Staff')");
function controller($class) {
    global $db;
    $ref = new ReflectionClass($class);
    $instance = $ref->newInstanceWithoutConstructor();
    $ref->getProperty('db')->setValue($instance, $db);
    return $instance;
}
function callJson($instance, $method, $data, $status) {
    http_response_code(200);
    ob_start();
    $instance->$method($data);
    $result = json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
    if (http_response_code() !== $status) throw new RuntimeException("$method expected $status: " . json_encode($result));
    return $result;
}
$register = controller(App\Http\Controllers\Auth\RegisterController::class);
$search = controller(App\Http\Controllers\KaryawanController::class);
$login = controller(App\Http\Controllers\Auth\LoginController::class);
foreach (['tetap', 'tidak_tetap'] as $type) {
    $result = callJson($search, 'search', ['q' => 'Test', 'jenis_karyawan' => $type], 200);
    if (count($result['data']) !== 1 || $result['data'][0]['has_account']) throw new RuntimeException('Invalid search results');
    $data = ['karyawan_id' => 1, 'jenis_karyawan' => $type, 'username' => $type, 'password' => 'test-secret'];
    callJson($register, 'register', $data, 201);
    callJson($register, 'register', $data, 409);
    $result = callJson($search, 'search', ['q' => 'Test', 'jenis_karyawan' => $type], 200);
    if (!$result['data'][0]['has_account']) throw new RuntimeException('Account not detected');
    callJson($login, 'login', $data, 403);
}
$db->exec("UPDATE users SET status = 'approved', is_approved = 1 WHERE username = 'tidak_tetap'");
$result = callJson($login, 'login', ['username' => 'tidak_tetap', 'password' => 'test-secret'], 200);
if ($result['user']['name'] !== 'Test Tidak Tetap' || $result['user']['nik'] !== 'TEST-TT' || empty($result['token'])) throw new RuntimeException('Temporary employee login identity missing');
callJson($register, 'register', ['jenis_karyawan' => 'invalid'], 400);
$db->exec("UPDATE karyawan_tidak_tetaps SET tanggal_berhenti = '2000-01-01'");
callJson($register, 'register', ['karyawan_id' => 1, 'jenis_karyawan' => 'tidak_tetap', 'username' => 'inactive', 'password' => 'test-secret'], 404);
echo "PASS: search, separate employee identities, registration, duplicate prevention, approval gate, login, inactive and invalid type checks.\n";
