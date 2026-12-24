<?php
require_once __DIR__ . '/../app/Http/Controllers/BirthdayController.php';

$sessionDirectory = __DIR__ . '/.birthday-sessions-' . uniqid();
mkdir($sessionDirectory);
session_save_path($sessionDirectory);
register_shutdown_function(function () use ($sessionDirectory) {
    foreach (glob($sessionDirectory . '/sess_*') as $file) unlink($file);
    rmdir($sessionDirectory);
});

// Replace the database connection; never modify employee records.
class BirthdayTestConnection
{
    public $employees = [];
    public function prepare($sql) { return new BirthdayTestStatement($this); }
}
class BirthdayTestStatement
{
    private $connection;
    private $id;
    public function __construct($connection) { $this->connection = $connection; }
    public function execute($params) { $this->id = $params[0]; }
    public function fetch() { return $this->connection->employees[$this->id] ?? false; }
}
$connection = new BirthdayTestConnection();
$property = new ReflectionProperty(Database::class, 'pdo');
$property->setAccessible(true);
$property->setValue(null, $connection);
$today = new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta'));
$birthday = '1990-' . $today->format('m-d');
$otherDay = '1990-' . $today->modify('+1 day')->format('m-d');
$connection->employees = [
    1 => ['nama_lengkap' => 'Andi', 'tanggal_lahir' => $birthday, 'pekerjaan' => 'STAFF'],
    2 => ['nama_lengkap' => 'Budi', 'tanggal_lahir' => $birthday, 'pekerjaan' => 'STAFF'],
    3 => ['nama_lengkap' => 'Citra', 'tanggal_lahir' => $otherDay, 'pekerjaan' => 'ADMIN'],
    4 => ['nama_lengkap' => 'Dina', 'tanggal_lahir' => null, 'pekerjaan' => ' it '],
];
$tokens = [];
foreach (array_keys($connection->employees) as $id) $tokens[$id] = App\Services\PwaSession::issue($id);
$checks = 0;
function checkBirthday($token, $preview, $status, $expected)
{
    global $checks;
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
    // Supplied user identifiers must not change the recipient or IT access.
    $_GET = ['user_id' => 4, 'requester_id' => 4];
    http_response_code(200);
    ob_start();
    (new App\Http\Controllers\BirthdayController())->show($preview);
    $result = json_decode(ob_get_clean(), true);
    if (http_response_code() !== $status) throw new RuntimeException('Unexpected HTTP status');
    foreach ($expected as $key => $value) {
        if (($result['data'][$key] ?? null) !== $value) throw new RuntimeException('Unexpected field: ' . $key);
    }
    $checks++;
}
checkBirthday('', false, 401, []);
checkBirthday($tokens[1], false, 200, ['show' => true, 'name' => 'Andi', 'can_preview' => false]);
checkBirthday($tokens[2], false, 200, ['show' => true, 'name' => 'Budi']);
checkBirthday($tokens[3], false, 200, ['show' => false, 'name' => null, 'can_preview' => false]);
checkBirthday($tokens[3], true, 403, []);
checkBirthday($tokens[1], true, 403, []);
checkBirthday($tokens[4], false, 200, ['show' => false, 'can_preview' => true]);
checkBirthday($tokens[4], true, 200, ['show' => true, 'name' => 'Dina', 'preview' => true]);
echo "Passed $checks birthday checks.\n";
