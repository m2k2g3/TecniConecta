<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

exigirRol(['admin']);

header('Content-Type: application/json; charset=utf-8');

$action = $_GET['action'] ?? '';
$pdo = obtenerConexion();

function formatearFechaSolicitud(?string $fecha): array {
    if (!$fecha) {
        return ['', ''];
    }

    $timestamp = strtotime($fecha);
    if ($timestamp === false) {
        return ['', ''];
    }

    return [
        date('d/m/Y', $timestamp),
        date('h:i a', $timestamp),
    ];
}

if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $sql = "SELECT
                    s.Id,
                    COALESCE(s.FechaProgramada, s.FechaCreacion) AS fecha_hora,
                    s.Direccion,
                    s.TipoServicio AS modalidad,
                    c.Nombre AS especialidad,
                    s.DescripcionProblema AS problema,
                    s.CostoEstimado AS costo,
                    s.MetodoPago,
                    s.Estado,
                    uCli.NombreCompleto AS cliente_nombre,
                    uTec.NombreCompleto AS tecnico_nombre
                FROM SolicitudesServicio s
                INNER JOIN Clientes cl ON cl.Id = s.ClienteId
                INNER JOIN Usuarios uCli ON uCli.Id = cl.UsuarioId
                INNER JOIN Categorias c ON c.Id = s.CategoriaId
                LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                ORDER BY s.FechaCreacion DESC, s.Id DESC";

        $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        $solicitudes = [];

        foreach ($rows as $row) {
            [$fecha, $hora] = formatearFechaSolicitud($row['fecha_hora'] ?? null);

            $solicitudes[] = [
                'id'               => (int)$row['Id'],
                'fecha_formateada' => $fecha,
                'hora_formateada'  => $hora,
                'cliente_nombre'   => $row['cliente_nombre'] ?? 'Cliente',
                'direccion'        => $row['Direccion'] ?? '',
                'modalidad'        => $row['modalidad'] ?? 'Domicilio',
                'tecnico_nombre'   => $row['tecnico_nombre'] ?? 'Por asignar',
                'especialidad'     => $row['especialidad'] ?? '',
                'problema'         => $row['problema'] ?? '',
                'costo'            => $row['costo'] !== null ? (float)$row['costo'] : 0,
                'metodo_pago'      => $row['MetodoPago'] ?? '',
                'estado'           => $row['Estado'] ?? 'Pendiente',
            ];
        }

        responderJson([
            'ok' => true,
            'admin' => [
                'nombre' => $_SESSION['usuario']['nombre'] ?? 'Administrador',
            ],
            'solicitudes' => $solicitudes,
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al consultar las solicitudes del sistema.',
        ], 500);
    }
}

if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $idSolicitud = isset($input['id_solicitud']) ? (int)$input['id_solicitud'] : 0;
    $nuevoEstado = trim((string)($input['estado'] ?? ''));
    $estadosPermitidos = ['Pendiente', 'Cotizado', 'Aceptado', 'EnProceso', 'Completado', 'Cancelado'];

    if ($idSolicitud <= 0 || !in_array($nuevoEstado, $estadosPermitidos, true)) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Estado o solicitud no válidos.',
        ], 400);
    }

    try {
        $stmt = $pdo->prepare('UPDATE SolicitudesServicio SET Estado = ? WHERE Id = ?');
        $stmt->execute([$nuevoEstado, $idSolicitud]);

        if ($stmt->rowCount() < 1) {
            responderJson([
                'ok' => false,
                'mensaje' => 'La solicitud no existe.',
            ], 404);
        }

        responderJson([
            'ok' => true,
            'id_solicitud' => $idSolicitud,
            'estado' => $nuevoEstado,
            'mensaje' => 'Estado actualizado correctamente.',
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'No se pudo actualizar el estado de la solicitud.',
        ], 500);
    }
}

responderJson([
    'ok' => false,
    'mensaje' => 'Acción no válida.',
], 404);
