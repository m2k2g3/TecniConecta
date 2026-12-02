<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

function fetchOne($pdo, $conexion, $sql, $params = [], $types = '') {
    if (isset($pdo) && $pdo instanceof PDO) {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }
    if (isset($conexion) && $conexion instanceof mysqli) {
        $stmt = $conexion->prepare($sql);
        if ($types !== '' && !empty($params)) {
            $stmt->bind_param($types, ...$params);
        }
        $stmt->execute();
        $res = $stmt->get_result();
        $row = $res ? $res->fetch_assoc() : null;
        $stmt->close();
        return $row;
    }
    throw new RuntimeException('Conexión de base de datos no disponible.');
}

function fetchAllRows($pdo, $conexion, $sql, $params = [], $types = '') {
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

if ($action === 'resumen' && $_SERVER['REQUEST_METHOD'] === 'GET') {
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

        // 1. Usuario autenticado (ajusta tabla/columnas según tu database/schema.sql)
        $usuario = fetchOne(
            $pdoConn,
            $myConn,
            "SELECT id, nombre, email, direccion FROM usuarios WHERE id = ? LIMIT 1",
            [$idUsuario],
            'i'
        );

        if (!$usuario) {
            http_response_code(404);
            echo json_encode([
                'ok' => false,
                'mensaje' => 'Cliente no encontrado.'
            ]);
            exit;
        }

        // 2. Solicitudes del cliente (ajusta tabla/columnas según tu database/schema.sql)
        $solicitudesRows = fetchAllRows(
            $pdoConn,
            $myConn,
            "SELECT id, especialidad AS servicio, direccion, tecnico_asignado, fecha_programada, costo_estimado, estado
             FROM solicitudes_cotizacion
             WHERE id_cliente = ?
             ORDER BY id DESC
             LIMIT 10",
            [$idUsuario],
            'i'
        );

        $enCurso = 0;
        $completados = 0;
        $solicitudesFormateadas = [];

        foreach ($solicitudesRows as $row) {
            $estadoLower = strtolower(trim($row['estado'] ?? ''));
            if (in_array($estadoLower, ['completado', 'completada', 'finalizado', 'finalizada'], true)) {
                $completados++;
            } else {
                $enCurso++;
            }

            $solicitudesFormateadas[] = [
                'id'               => $row['id'],
                'servicio'         => $row['servicio'] ?? '',
                'direccion'        => $row['direccion'] ?? '',
                'tecnico_asignado' => $row['tecnico_asignado'] ?? 'Por asignar',
                'fecha_programada' => $row['fecha_programada'] ?? '',
                'costo_estimado'   => $row['costo_estimado'] ?? '$0 COP',
                'estado'           => $row['estado'] ?? 'Solicitado'
            ];
        }

        // 3. Técnicos aprobados por el Administrador (EstadoVerificacion = 'Verificado' y cuenta activa)
        $serviciosRows = fetchAllRows(
            $pdoConn,
            $myConn,
            "SELECT t.id AS id,
                    u.NombreCompleto AS tecnico,
                    c.Nombre AS categoria,
                    COALESCE(e.Nombre, c.Nombre) AS especialidad,
                    COALESCE(u.Ciudad, '') AS ciudad,
                    t.AnosExperiencia AS experiencia,
                    COALESCE(v.CalificacionPromedio, 4.8) AS calificacion,
                    COALESCE(t.ServiciosOfrecidos, '') AS descripcion,
                    t.PrecioBaseVisita AS tarifa_visita
             FROM Tecnicos t
             INNER JOIN Usuarios u ON u.Id = t.UsuarioId
             INNER JOIN Categorias c ON c.Id = t.CategoriaId
             LEFT JOIN Especialidades e ON e.Id = t.EspecialidadId
             LEFT JOIN vw_EstadisticasTecnico v ON v.TecnicoId = t.Id
             WHERE t.EstadoVerificacion = 'Verificado'
               AND u.EstaActivo = 1
             ORDER BY calificacion DESC"
        );

        $serviciosFormateados = array_map(function ($t) {
            $precio = isset($t['tarifa_visita']) ? '$' . number_format((float)$t['tarifa_visita'], 0, ',', '.') . ' COP' : '$0 COP';
            $exp = isset($t['experiencia']) ? ((int)$t['experiencia'] . ' años exp.') : '';
            return [
                'id'            => $t['id'],
                'id_tecnico'    => $t['id'],
                'categoria'     => $t['categoria'] ?? '',
                'especialidad'  => $t['especialidad'] ?? '',
                'ciudad'        => $t['ciudad'] ?? '',
                'calificacion'  => number_format((float)($t['calificacion'] ?? 4.8), 1, ',', ''),
                'experiencia'   => $exp,
                'tecnico'       => $t['tecnico'] ?? '',
                'descripcion'   => $t['descripcion'] ?? '',
                'tarifa_visita' => $precio,
                'aprobado'      => true
            ];
        }, $serviciosRows);

        echo json_encode([
            'ok' => true,
            'usuario' => [
                'id'                       => $usuario['id'],
                'nombre'                   => $usuario['nombre'],
                'email'                    => $usuario['email'] ?? '',
                'direccion'                => $usuario['direccion'] ?? '',
                'notificaciones_no_leidas' => 1
            ],
            'estadisticas' => [
                'en_curso'          => $enCurso,
                'completados'       => $completados,
                'total_solicitudes' => count($solicitudesFormateadas)
            ],
            'solicitudes_recientes'  => $solicitudesFormateadas,
            'servicios_recomendados' => $serviciosFormateados
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'mensaje' => 'Error al cargar el resumen del panel de cliente.'
        ]);
    }
    exit;
}

if ($action === 'detalleSolicitud' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idSolicitud = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    $idUsuario   = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;

    if (!$idUsuario || $idSolicitud <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'mensaje' => 'Solicitud inválida.']);
        exit;
    }

    try {
        $pdoConn = (isset($pdo) && $pdo instanceof PDO) ? $pdo : null;
        $myConn  = (isset($conexion) && $conexion instanceof mysqli) ? $conexion : null;

        $detalle = fetchOne(
            $pdoConn,
            $myConn,
            "SELECT * FROM solicitudes_cotizacion WHERE id = ? AND id_cliente = ? LIMIT 1",
            [$idSolicitud, $idUsuario],
            'ii'
        );

        echo json_encode([
            'ok' => (bool) $detalle,
            'detalle' => $detalle
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'mensaje' => 'Error al consultar el detalle.']);
    }
    exit;
}

http_response_code(404);
echo json_encode([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
]);