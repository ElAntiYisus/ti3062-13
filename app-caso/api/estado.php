<?php
// ============================================================
// TI3062 - Proyecto Integrador | N.° de lista 13
// API de solo lectura: ultimo estado de seguridad de cada instancia.
// Ruta en web-13: /var/www/html/api/estado.php
// - Requiere el encabezado X-Api-Token (token en /etc/ti3062/api.ini, 640 root:www-data)
// - Usa el usuario api_13 (solo SELECT sobre estado_seguridad)
// ============================================================
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function salir(int $codigo, array $cuerpo): void {
    http_response_code($codigo);
    echo json_encode($cuerpo, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') salir(405, ['error' => 'Metodo no permitido']);

$cfg = parse_ini_file('/etc/ti3062/api.ini');
if ($cfg === false || empty($cfg['token'])) salir(500, ['error' => 'Error de configuracion']);

$token = $_SERVER['HTTP_X_API_TOKEN'] ?? '';
if (!is_string($token) || !hash_equals((string)$cfg['token'], $token)) {
    error_log('ti3062-13 api: token invalido desde ' . ($_SERVER['REMOTE_ADDR'] ?? '?'));
    salir(401, ['error' => 'No autorizado']);
}

try {
    $pdo = new PDO(
        "mysql:host={$cfg['host']};dbname={$cfg['dbname']};charset=utf8mb4",
        $cfg['user'],
        $cfg['pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
    $filas = $pdo->query(
        'SELECT e.instancia, e.recolectado_en, e.contenido
           FROM estado_seguridad e
           JOIN (SELECT instancia, MAX(id) AS id FROM estado_seguridad GROUP BY instancia) u ON u.id = e.id
          ORDER BY e.instancia'
    )->fetchAll();
} catch (PDOException $e) {
    salir(502, ['error' => 'No se pudo leer la base de datos']);
}

salir(200, [
    'generado' => gmdate('c'),
    'origen' => 'web-13 -> bd-13 (ti3062_13.estado_seguridad)',
    'instancias' => array_map(fn($f) => json_decode($f['contenido'], true), $filas),
]);
