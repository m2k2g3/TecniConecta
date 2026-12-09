<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

function runSelect($pdo, $conexion, $sql, $params = [], $types = '') {
    if (isset($pdo) && $pdo instanceof PDO) {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    }
    if (isset($conexion) && $conexion instanceof mysqli) {
        $stmt = $conexion->prepare($sql);
        if ($types !== '' && !empty($params)) {
            $stmt->bind_param($types, ...$params);
        }
        $stmt->execute();
        $res = $stmt->get_result();
        $rows = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        $stmt->close();
        return $rows;
    }
    throw new RuntimeException('Conexión de base de datos no disponible.');
}

function runWrite($pdo, $conexion, $sql, $params = [], $types = '') {
    if (isset($pdo) && $pdo instanceof PDO) {
        $stmt = $pdo->prepare($sql);
        return $stmt->execute($params);
    }
    if (isset($conexion) && $conexion instanceof mysqli) {
        $stmt = $conexion->prepare($sql);
        if ($types !== '' && !empty($params)) {
            $stmt->bind_param($types, ...$params);
        }
        $ok = $stmt->execute();
        $stmt->close();
        return $ok;
    }
    throw new RuntimeException('Conexión de base de datos no disponible.');
}

$pdoConn = (isset($pdo) && $pdo instanceof PDO) ? $pdo : null;
$myConn  = (isset($conexion) && $conexion instanceof mysqli) ? $conexion : null;

// 1. Listar solicitudes y servicios para el panel de administrador
if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idAdmin = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;

    try {
        $adminData = ['nombre' => 'Administrador Principal'];
        if ($idAdmin) {
            $admins = runSelect(
                $pdoConn,
                $myConn,
                "SELECT id, nombre FROM usuarios WHERE id = ? LIMIT 1",
                [$idAdmin],
                'i'
            );
            if (!empty($admins[0])) {
                $adminData = $admins[0];
            }
        }

        // Ajusta nombres de tablas y columnas según tu database/schema.sql
        $sql = "SELECT
                    s.id,
                    s.fecha_hora,
                    s.direccion,
                    s.modalidad,
                    s.especialidad,
                    s.descripcion_falla AS problema,
                    s.costo_inicial_cop AS costo,
                    s.metodo_pago,
                    s.estado,
                    c.nombre AS cliente_nombre,
                    t.nombre AS tecnico_nombre
                FROM solicitudes_cotizacion s
                LEFT JOIN usuarios c ON s.id_cliente = c.id
                LEFT JOIN tecnicos t ON s.id_tecnico = t.id
                ORDER BY s.id DESC";

        $rows = runSelect($pdoConn, $myConn, $sql);
        $solicitudes = [];

        foreach ($rows as $r) {
            $fechaStr = '';
            $horaStr = '';
            if (!empty($r['fecha_hora'])) {
                $ts = strtotime($r['fecha_hora']);
                if ($ts !== false) {
                    $fechaStr = date('d/m/Y', $ts);
                    $horaStr = date('h:i a', $ts);
                }
            }

            $solicitudes[] = [
                'id'               => $r['id'],
                'fecha_formateada' => $fechaStr,
                'hora_formateada'  => $horaStr,
                'cliente_nombre'   => $r['cliente_nombre'] ?? 'Cliente',
                'direccion'        => $r['direccion'] ?? '',
                'modalidad'        => $r['modalidad'] ?? 'A Domicilio',
                'tecnico_nombre'   => $r['tecnico_nombre'] ?? 'Por asignar',
                'especialidad'     => $r['especialidad'] ?? '',
                'problema'         => $r['problema'] ?? '',
                'costo'            => $r['costo'] ?? 0,
                'metodo_pago'      => $r['metodo_pago'] ?? '',
                'estado'           => $r['estado'] ?? 'Solicitado'
            ];
        }

        echo json_encode([
            'ok' => true,
            'admin' => $adminData,
            'solicitudes' => $solicitudes
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al consultar las solicitudes del sistema.'
        ]);
    }
    exit;
}

// 2. Cambiar estado de una solicitud
if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $idSolicitud = isset($input['id_solicitud']) ? (int) $input['id_solicitud'] : 0;
    $nuevoEstado = trim($input['estado'] ?? '');

    $estadosPermitidos = ['Solicitado', 'Aceptado', 'En Domicilio', 'Completado', 'Cancelado'];

    if ($idSolicitud <= 0 || !in_array($nuevoEstado, $estadosPermitidos, true)) {
        http_response_code(400);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Estado o solicitud no válidos.'
        ]);
        exit;
    }

    try {
        runWrite(
            $pdoConn,
            $myConn,
            "UPDATE solicitudes_cotizacion SET estado = ? WHERE id = ?",
            [$nuevoEstado, $idSolicitud],
            'si'
        );

        echo json_encode([
            'ok' => true,
            'id_solicitud' => $idSolicitud,
            'estado' => $nuevoEstado,
            'mensaje' => 'Estado actualizado correctamente.'
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'No se pudo actualizar el estado de la solicitud.'
        ]);
    }
    exit;
}

http_response_code(404);
echo json_encode([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
]);