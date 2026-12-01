<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

/**
 * 1. Obtener datos del usuario autenticado desde la BD
 */
if ($action === 'usuarioActual' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idUsuario = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;

    if (!$idUsuario) {
        http_response_code(401);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'No hay una sesión de usuario activa.'
        ]);
        exit;
    }

    try {
        // Ajusta los nombres de columnas/tabla según tu database/schema.sql
        $sql = "SELECT id, nombre, email, direccion FROM usuarios WHERE id = ? LIMIT 1";
        $usuario = null;

        if (isset($pdo) && $pdo instanceof PDO) {
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$idUsuario]);
            $usuario = $stmt->fetch(PDO::FETCH_ASSOC);
        } elseif (isset($conexion) && $conexion instanceof mysqli) {
            $stmt = $conexion->prepare($sql);
            $stmt->bind_param('i', $idUsuario);
            $stmt->execute();
            $res = $stmt->get_result();
            $usuario = $res ? $res->fetch_assoc() : null;
            $stmt->close();
        }

        if (!$usuario) {
            http_response_code(404);
            echo json_encode([
                'ok' => false,
                'mensaje' => 'Usuario no encontrado en la base de datos.'
            ]);
            exit;
        }

        echo json_encode([
            'ok' => true,
            'usuario' => $usuario
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al consultar los datos del usuario.'
        ]);
    }
    exit;
}

/**
 * 2. Crear nueva solicitud de cotización vinculada al cliente en sesión
 */
if ($action === 'crear' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);

    if (!is_array($input)) {
        $input = $_POST;
    }

    $idCliente        = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? ($input['id_cliente'] ?? null);
    $idTecnico        = isset($input['id_tecnico']) ? (int) $input['id_tecnico'] : 0;
    $especialidad     = trim($input['especialidad'] ?? '');
    $urgencia         = trim($input['urgencia'] ?? '');
    $modalidad        = trim($input['modalidad'] ?? '');
    $metodoPago       = trim($input['metodo_pago'] ?? '');
    $descripcionFalla = trim($input['descripcion_falla'] ?? '');
    $especificaciones = trim($input['especificaciones_tecnicas'] ?? '');
    $direccion        = trim($input['direccion'] ?? '');
    $fechaHora        = trim($input['fecha_hora'] ?? '');
    $costoInicialCop  = 0;
    $estado           = 'Solicitado';

    if (!$idCliente) {
        http_response_code(401);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Debes iniciar sesión para solicitar una cotización.'
        ]);
        exit;
    }

    if ($idTecnico <= 0 || $especialidad === '' || $descripcionFalla === '' || $direccion === '') {
        http_response_code(400);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Completa todos los campos obligatorios para enviar la cotización.'
        ]);
        exit;
    }

    $fechaHoraFormateada = null;
    if ($fechaHora !== '') {
        $timestamp = strtotime($fechaHora);
        if ($timestamp !== false) {
            $fechaHoraFormateada = date('Y-m-d H:i:s', $timestamp);
        }
    }

    try {
        // Ajusta el nombre de la tabla y columnas según tu database/schema.sql
        $sql = "INSERT INTO solicitudes_cotizacion (
                    id_cliente,
                    id_tecnico,
                    especialidad,
                    urgencia,
                    modalidad,
                    metodo_pago,
                    descripcion_falla,
                    especificaciones_tecnicas,
                    direccion,
                    fecha_hora,
                    costo_inicial_cop,
                    estado
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

        if (isset($pdo) && $pdo instanceof PDO) {
            $stmt = $pdo->prepare($sql);
            $stmt->execute([
                $idCliente,
                $idTecnico,
                $especialidad,
                $urgencia,
                $modalidad,
                $metodoPago,
                $descripcionFalla,
                $especificaciones,
                $direccion,
                $fechaHoraFormateada,
                $costoInicialCop,
                $estado
            ]);
            $idInsertado = $pdo->lastInsertId();
        } elseif (isset($conexion) && $conexion instanceof mysqli) {
            $stmt = $conexion->prepare($sql);
            $stmt->bind_param(
                'iissssssssds',
                $idCliente,
                $idTecnico,
                $especialidad,
                $urgencia,
                $modalidad,
                $metodoPago,
                $descripcionFalla,
                $especificaciones,
                $direccion,
                $fechaHoraFormateada,
                $costoInicialCop,
                $estado
            );
            $stmt->execute();
            $idInsertado = $stmt->insert_id;
            $stmt->close();
        } else {
            throw new RuntimeException('No se encontró una conexión válida ($pdo o $conexion).');
        }

        echo json_encode([
            'ok' => true,
            'id_solicitud' => $idInsertado,
            'mensaje' => 'Solicitud de cotización registrada correctamente.'
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al guardar la solicitud en la base de datos.'
        ]);
    }
    exit;
}

http_response_code(404);
echo json_encode([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
]);