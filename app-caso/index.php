<?php
// ============================================================
// TI3062 - Proyecto Integrador | N.° de lista 13
// App del caso: Control de acceso a laboratorio (web-13)
// Las credenciales se leen desde /etc/ti3062/app.ini (fuera del codigo)
// ============================================================

$cfg = parse_ini_file('/etc/ti3062/app.ini');
if ($cfg === false) {
    http_response_code(500);
    exit('Error de configuracion.');
}

try {
    $pdo = new PDO(
        "mysql:host={$cfg['host']};dbname={$cfg['dbname']};charset=utf8mb4",
        $cfg['user'],
        $cfg['pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
} catch (PDOException $e) {
    http_response_code(500);
    exit('No se pudo conectar a la base de datos.');
}

function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        if (($_POST['accion'] ?? '') === 'usuario') {
            $rut = trim($_POST['rut'] ?? '');
            $nombre = trim($_POST['nombre'] ?? '');
            $carrera = trim($_POST['carrera'] ?? '');
            if ($rut === '' || $nombre === '' || $carrera === '') throw new Exception('Completa todos los campos del usuario.');
            $st = $pdo->prepare('INSERT INTO usuarios (rut, nombre, carrera) VALUES (?, ?, ?)');
            $st->execute([$rut, $nombre, $carrera]);
            $msg = 'Usuario registrado correctamente.';
        } elseif (($_POST['accion'] ?? '') === 'acceso') {
            $uid = (int)($_POST['usuario_id'] ?? 0);
            $lab = trim($_POST['laboratorio'] ?? '');
            $tipo = $_POST['tipo'] ?? '';
            if ($uid <= 0 || $lab === '' || !in_array($tipo, ['entrada', 'salida'], true)) throw new Exception('Datos de acceso no validos.');
            $st = $pdo->prepare('INSERT INTO registros_acceso (usuario_id, laboratorio, tipo) VALUES (?, ?, ?)');
            $st->execute([$uid, $lab, $tipo]);
            $msg = 'Acceso registrado correctamente.';
        }
    } catch (PDOException $e) {
        $err = ($e->getCode() == 23000) ? 'El RUT ya existe o el usuario no es valido.' : 'Error al guardar en la base de datos.';
    } catch (Exception $e) {
        $err = $e->getMessage();
    }
}

$usuarios = $pdo->query('SELECT id, rut, nombre, carrera FROM usuarios ORDER BY nombre')->fetchAll();
$registros = $pdo->query(
    'SELECT r.id, u.rut, u.nombre, r.laboratorio, r.tipo, r.fecha_hora
     FROM registros_acceso r JOIN usuarios u ON u.id = r.usuario_id
     ORDER BY r.fecha_hora DESC LIMIT 100'
)->fetchAll();
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Control de Acceso a Laboratorio | web-13</title>
<style>
  body { font-family: system-ui, Arial, sans-serif; margin: 0; background: #f4f5f7; color: #222; }
  header { background: #c8102e; color: #fff; padding: 14px 24px; }
  header h1 { margin: 0; font-size: 20px; }
  header small { opacity: .85; }
  main { max-width: 1000px; margin: 20px auto; padding: 0 16px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card { background: #fff; border-radius: 8px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.1); margin-bottom: 16px; }
  h2 { font-size: 16px; margin-top: 0; }
  label { display: block; font-size: 13px; margin: 8px 0 4px; }
  input, select { width: 100%; padding: 8px; border: 1px solid #ccc; border-radius: 4px; box-sizing: border-box; }
  button { margin-top: 12px; background: #c8102e; color: #fff; border: 0; padding: 9px 16px; border-radius: 4px; cursor: pointer; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 8px; border-bottom: 1px solid #eee; }
  th { background: #fafafa; }
  .ok { background: #e6f4ea; color: #1e6b34; padding: 10px; border-radius: 4px; margin-bottom: 16px; }
  .bad { background: #fdecea; color: #8a1c13; padding: 10px; border-radius: 4px; margin-bottom: 16px; }
  .tag { padding: 2px 8px; border-radius: 10px; font-size: 12px; }
  .entrada { background: #e6f4ea; color: #1e6b34; } .salida { background: #fff4e5; color: #8a5300; }
  @media (max-width: 700px) { .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<header>
  <h1>Control de Acceso a Laboratorio</h1>
  <small>TI3062 · Proyecto Integrador · servidor web-13 · BD en bd-13 (subred privada)</small>
</header>
<main>
  <?php if ($msg): ?><div class="ok"><?= h($msg) ?></div><?php endif; ?>
  <?php if ($err): ?><div class="bad"><?= h($err) ?></div><?php endif; ?>

  <div class="grid">
    <form class="card" method="post">
      <h2>Registrar usuario</h2>
      <input type="hidden" name="accion" value="usuario">
      <label>RUT</label><input name="rut" maxlength="12" placeholder="12.345.678-9" required>
      <label>Nombre completo</label><input name="nombre" maxlength="100" required>
      <label>Carrera</label><input name="carrera" maxlength="100" required>
      <button type="submit">Guardar usuario</button>
    </form>

    <form class="card" method="post">
      <h2>Registrar acceso</h2>
      <input type="hidden" name="accion" value="acceso">
      <label>Usuario</label>
      <select name="usuario_id" required>
        <option value="">Seleccione…</option>
        <?php foreach ($usuarios as $u): ?>
          <option value="<?= (int)$u['id'] ?>"><?= h($u['nombre']) ?> (<?= h($u['rut']) ?>)</option>
        <?php endforeach; ?>
      </select>
      <label>Laboratorio</label>
      <select name="laboratorio" required>
        <option>Lab. Redes</option><option>Lab. Computación 1</option><option>Lab. Computación 2</option>
      </select>
      <label>Tipo</label>
      <select name="tipo" required><option value="entrada">Entrada</option><option value="salida">Salida</option></select>
      <button type="submit">Registrar acceso</button>
    </form>
  </div>

  <div class="card">
    <h2>Registros de acceso (<?= count($registros) ?>)</h2>
    <table>
      <tr><th>#</th><th>RUT</th><th>Nombre</th><th>Laboratorio</th><th>Tipo</th><th>Fecha y hora</th></tr>
      <?php foreach ($registros as $r): ?>
        <tr>
          <td><?= (int)$r['id'] ?></td><td><?= h($r['rut']) ?></td><td><?= h($r['nombre']) ?></td>
          <td><?= h($r['laboratorio']) ?></td>
          <td><span class="tag <?= h($r['tipo']) ?>"><?= h($r['tipo']) ?></span></td>
          <td><?= h($r['fecha_hora']) ?></td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$registros): ?><tr><td colspan="6">Sin registros aún.</td></tr><?php endif; ?>
    </table>
  </div>

  <div class="card">
    <h2>Usuarios registrados (<?= count($usuarios) ?>)</h2>
    <table>
      <tr><th>RUT</th><th>Nombre</th><th>Carrera</th></tr>
      <?php foreach ($usuarios as $u): ?>
        <tr><td><?= h($u['rut']) ?></td><td><?= h($u['nombre']) ?></td><td><?= h($u['carrera']) ?></td></tr>
      <?php endforeach; ?>
    </table>
  </div>
</main>
</body>
</html>
