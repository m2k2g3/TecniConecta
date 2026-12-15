<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

<<<<<<< HEAD
$action = $_GET['action'] ?? '';
=======
$action = $_GET['action'] ?? 'listar';
>>>>>>> 98fd555aac3c927118dab4880fdeddb80614238a
$admin = exigirRol(['admin']);

try {
    $pdo = obtenerConexion();

    if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
<<<<<<< HEAD
        $sql = "SELECT u.Id AS usuario_id,
                       c.Id AS cliente_id,
                       u.NombreCompleto AS nombre,
                       u.CorreoElectronico AS email,
                       u.Telefono AS telefono,
                       u.Direccion AS direccion,
                       u.Ciudad AS ciudad,
                       u.EstaActivo AS activo,
                       u.FechaCreacion AS fecha_registro,
                       COUNT(s.Id) AS solicitudes
                FROM Usuarios u
                INNER JOIN Clientes c ON c.UsuarioId = u.Id
                LEFT JOIN SolicitudesServicio s ON s.ClienteId = c.Id
                WHERE u.Rol = 'Cliente'
                GROUP BY u.Id, c.Id, u.NombreCompleto, u.CorreoElectronico, u.Telefono,
                         u.Direccion, u.Ciudad, u.EstaActivo, u.FechaCreacion
                ORDER BY u.FechaCreacion DESC, u.Id DESC";

        $filas = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        $clientes = array_map(static function (array $fila): array {
            return [
                'id' => (int)$fila['cliente_id'],
                'usuario_id' => (int)$fila['usuario_id'],
                'nombre' => (string)$fila['nombre'],
                'email' => (string)($fila['email'] ?? ''),
                'telefono' => (string)($fila['telefono'] ?? ''),
                'direccion' => (string)($fila['direccion'] ?? ''),
                'ciudad' => (string)($fila['ciudad'] ?? ''),
                'fecha_registro' => (string)($fila['fecha_registro'] ?? ''),
                'solicitudes' => (int)$fila['solicitudes'],
                'activo' => (int)$fila['activo'] === 1
            ];
        }, $filas);
=======
        $sql = "SELECT c.Id AS id,
                       u.Id AS usuario_id,
                       u.NombreCompleto AS nombre,
                       u.CorreoElectronico AS email,
                       COALESCE(u.Telefono, '') AS telefono,
                       COALESCE(u.Ciudad, '') AS ciudad,
                       COALESCE(u.Direccion, '') AS direccion,
                       u.EstaActivo AS activo,
                       u.FechaCreacion AS fecha_registro,
                       COUNT(s.Id) AS total_solicitudes
                FROM Clientes c
                JOIN Usuarios u ON u.Id = c.UsuarioId
                LEFT JOIN SolicitudesServicio s ON s.ClienteId = c.Id
                GROUP BY c.Id, u.Id, u.NombreCompleto, u.CorreoElectronico,
                         u.Telefono, u.Ciudad, u.Direccion, u.EstaActivo, u.FechaCreacion
                ORDER BY u.FechaCreacion DESC, c.Id DESC";

        $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);

        $clientes = array_map(static function ($row) {
            return [
                'id' => (int)$row['id'],
                'usuario_id' => (int)$row['usuario_id'],
                'nombre' => $row['nombre'],
                'email' => $row['email'],
                'telefono' => $row['telefono'],
                'ciudad' => $row['ciudad'],
                'direccion' => $row['direccion'],
                'activo' => (int)$row['activo'] === 1,
                'fecha_registro' => $row['fecha_registro'],
                'total_solicitudes' => (int)$row['total_solicitudes']
            ];
        }, $rows);
>>>>>>> 98fd555aac3c927118dab4880fdeddb80614238a

        responderJson([
            'ok' => true,
            'admin' => ['nombre' => $admin['nombre']],
            'clientes' => $clientes
        ]);
    }

<<<<<<< HEAD
    if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) {
            $input = $_POST;
        }

        $usuarioId = (int)($input['usuario_id'] ?? 0);
        $activo = (int)($input['activo'] ?? -1);
        if ($usuarioId <= 0 || !in_array($activo, [0, 1], true)) {
            responderJson(['ok' => false, 'mensaje' => 'Datos inválidos para actualizar el cliente.'], 400);
        }

        $stmt = $pdo->prepare("UPDATE Usuarios SET EstaActivo = ? WHERE Id = ? AND Rol = 'Cliente'");
        $stmt->execute([$activo, $usuarioId]);
        if ($stmt->rowCount() < 1) {
            responderJson(['ok' => false, 'mensaje' => 'Cliente no encontrado.'], 404);
        }

        responderJson([
            'ok' => true,
            'usuario_id' => $usuarioId,
            'activo' => $activo,
            'mensaje' => $activo === 1 ? 'Cliente habilitado correctamente.' : 'Cliente suspendido correctamente.'
        ]);
    }

    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
} catch (Throwable $e) {
    responderJson([
        'ok' => false,
        'mensaje' => 'Error al consultar los clientes.'
    ], 500);
=======
    responderJson(['ok' => false, 'mensaje' => 'Acción no válida'], 400);
} catch (Throwable $e) {
    responderJson(['ok' => false, 'mensaje' => 'Error al consultar clientes: ' . $e->getMessage()], 500);
>>>>>>> 98fd555aac3c927118dab4880fdeddb80614238a
}
