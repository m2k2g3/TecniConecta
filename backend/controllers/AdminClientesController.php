<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? 'listar';
$admin = exigirRol(['admin']);

try {
    $pdo = obtenerConexion();

    if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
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

        responderJson([
            'ok' => true,
            'admin' => ['nombre' => $admin['nombre']],
            'clientes' => $clientes
        ]);
    }

    responderJson(['ok' => false, 'mensaje' => 'Acción no válida'], 400);
} catch (Throwable $e) {
    responderJson(['ok' => false, 'mensaje' => 'Error al consultar clientes: ' . $e->getMessage()], 500);
}
