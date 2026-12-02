<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

function runQueryAll($pdo, $conexion, $sql, $params = [], $types = '') {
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

function runQueryOne($pdo, $conexion, $sql, $params = [], $types = '') {
    $rows = runQueryAll($pdo, $conexion, $sql, $params, $types);
    return $rows[0] ?? null;
}

if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idUsuario = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;

    if (!$idUsuario) {
        http_response_code(401);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'No hay sesión de cliente activa.'
        ]);
        exit;
    }

    try {
        $pdoConn = (isset($pdo) && $pdo instanceof PDO) ? $pdo : null;
        $myConn  = (isset($conexion) && $conexion instanceof mysqli) ? $conexion : null;

        // 1. Usuario autenticado
        $usuario = runQueryOne(
            $pdoConn,
            $myConn,
            "SELECT id, nombre, email FROM usuarios WHERE id = ? LIMIT 1",
            [$idUsuario],
            'i'
        );

        if (!$usuario) {
            http_response_code(404);
            echo json_encode([
                'ok' => false,
                'mensaje' => 'Usuario no encontrado.'
            ]);
            exit;
        }

        // 2. Solicitudes del cliente (ajusta tabla y columnas según tu database/schema.sql)
        $rows = runQueryAll(
            $pdoConn,
            $myConn,
            "SELECT id, titulo, descripcion_falla AS descripcion, profesional, metodo_pago,
                    especialidad AS categoria, modalidad, fecha_hora, direccion,
                    presupuesto, estado, estado_revision, imagen
             FROM solicitudes_cotizacion
             WHERE id_cliente = ?
             ORDER BY id DESC",
            [$idUsuario],
            'i'
        );

        $pendientes = 0;
        $cotizadas = 0;
        $enProceso = 0;
        $solicitudes = [];

        foreach ($rows as $r) {
            $estadoLower = strtolower(trim($r['estado'] ?? 'solicitado'));
            if (strpos($estadoLower, 'cotiz') !== false) {
                $cotizadas++;
            } elseif (strpos($estadoLower, 'proceso') !== false || strpos($estadoLower, 'curso') !== false) {
                $enProceso++;
            } elseif (strpos($estadoLower, 'finaliz') === false && strpos($estadoLower, 'complet') === false) {
                $pendientes++;
            }

            $solicitudes[] = [
                'id'              => $r['id'],
                'titulo'          => $r['titulo'] ?? '',
                'descripcion'     => $r['descripcion'] ?? '',
                'profesional'     => $r['profesional'] ?? 'Por asignar',
                'metodo_pago'     => $r['metodo_pago'] ?? '',
                'categoria'       => $r['categoria'] ?? '',
                'modalidad'       => $r['modalidad'] ?? 'A Domicilio',
                'fecha_hora'      => $r['fecha_hora'] ?? '',
                'direccion'       => $r['direccion'] ?? '',
                'presupuesto'     => $r['presupuesto'] ?? '$0 COP',
                'estado'          => $r['estado'] ?? 'Solicitado',
                'estado_revision' => $r['estado_revision'] ?? 'En revisión',
                'imagen'          => $r['imagen'] ?? ''
            ];
        }

        echo json_encode([
            'ok' => true,
            'usuario' => [
                'id'                       => $usuario['id'],
                'nombre'                   => $usuario['nombre'],
                'email'                    => $usuario['email'] ?? '',
                'notificaciones_no_leidas' => 1
            ],
            'contadores' => [
                'total'      => count($solicitudes),
                'pendientes' => $pendientes,
                'cotizadas'  => $cotizadas,
                'en_proceso' => $enProceso
            ],
            'solicitudes' => $solicitudes
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al consultar las solicitudes del cliente.'
        ]);
    }
    exit;
}

http_response_code(404);
echo json_encode([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
]);