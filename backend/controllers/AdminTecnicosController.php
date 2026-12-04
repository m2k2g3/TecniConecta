<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

function queryRows($pdo, $conexion, $sql, $params = [], $types = '') {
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

function executeStatement($pdo, $conexion, $sql, $params = [], $types = '') {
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

// 1. Listar técnicos con estado de validación, calificación y trabajos realizados
if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idAdmin = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;

    try {
        $adminRow = null;
        if ($idAdmin) {
            $admins = queryRows(
                $pdoConn,
                $myConn,
                "SELECT id, nombre FROM usuarios WHERE id = ? LIMIT 1",
                [$idAdmin],
                'i'
            );
            $adminRow = $admins[0] ?? null;
        }

        // Ajusta tablas y columnas según tu database/schema.sql
        $sql = "SELECT
                    t.id,
                    t.nombre,
                    t.email,
                    t.avatar,
                    t.especialidad,
                    t.descripcion_servicio,
                    t.experiencia,
                    t.calificacion,
                    t.tarifa_base,
                    t.tarifa_max,
                    t.estado_validacion AS estado,
                    t.documento_pdf,
                    COUNT(s.id) AS trabajos_realizados
                FROM tecnicos t
                LEFT JOIN solicitudes_cotizacion s
                    ON s.id_tecnico = t.id
                   AND LOWER(s.estado) IN ('completado', 'completada', 'finalizado', 'finalizada')
                GROUP BY t.id
                ORDER BY t.id ASC";

        $rows = queryRows($pdoConn, $myConn, $sql);

        echo json_encode([
            'ok' => true,
            'admin' => $adminRow ?: ['nombre' => 'Administrador Principal'],
            'tecnicos' => $rows
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al consultar el directorio de técnicos.'
        ]);
    }
    exit;
}

// 2. Suspender o habilitar técnico (bloquea login y recepción de solicitudes si está Suspendido)
if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $idTecnico = isset($input['id_tecnico']) ? (int) $input['id_tecnico'] : 0;
    $nuevoEstado = trim($input['estado'] ?? '');

    if ($idTecnico <= 0 || !in_array($nuevoEstado, ['Aprobado', 'Suspendido', 'Pendiente'], true)) {
        http_response_code(400);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Datos inválidos para actualizar el estado del técnico.'
        ]);
        exit;
    }

    $disponible = ($nuevoEstado === 'Suspendido') ? 0 : 1;

    try {
        executeStatement(
            $pdoConn,
            $myConn,
            "UPDATE tecnicos SET estado_validacion = ?, disponible = ? WHERE id = ?",
            [$nuevoEstado, $disponible, $idTecnico],
            'sii'
        );

        echo json_encode([
            'ok' => true,
            'id_tecnico' => $idTecnico,
            'estado' => $nuevoEstado,
            'disponible' => $disponible,
            'mensaje' => "Estado del técnico actualizado a {$nuevoEstado}."
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'No se pudo actualizar el estado del técnico.'
        ]);
    }
    exit;
}

http_response_code(404);
echo json_encode([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
]);