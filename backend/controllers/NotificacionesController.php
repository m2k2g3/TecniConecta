<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

iniciarSesionSegura();
header('Content-Type: application/json; charset=utf-8');

$action = $_GET['action'] ?? $_GET['accion'] ?? '';

function obtenerUsuarioIdSesion(): ?int {
    if (!empty($_SESSION['usuario']['id'])) {
        return (int)$_SESSION['usuario']['id'];
    }
    $fallback = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;
    return $fallback ? (int)$fallback : null;
}

function clasificarNotificacion(array $row): string {
    $texto = strtolower(trim(($row['Titulo'] ?? '') . ' ' . ($row['Mensaje'] ?? '')));
    $estado = strtolower(trim($row['EstadoSolicitud'] ?? ''));

    if (
        $estado === 'completado' ||
        strpos($texto, 'complet') !== false ||
        strpos($texto, 'finaliz') !== false ||
        strpos($texto, 'calific') !== false
    ) {
        return 'Completadas';
    }

    if (
        $estado === 'enproceso' ||
        $estado === 'aceptado' ||
        strpos($texto, 'proceso') !== false ||
        strpos($texto, 'curso') !== false ||
        strpos($texto, 'camino') !== false ||
        strpos($texto, 'asignad') !== false
    ) {
        return 'En Proceso';
    }

    return 'Cotizaciones';
}

// =====================================================
// 1. LISTAR HISTORIAL DE NOTIFICACIONES DEL CLIENTE
// =====================================================
if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $usuarioId = obtenerUsuarioIdSesion();
    if (!$usuarioId) {
        responderJson(['ok' => false, 'mensaje' => 'No hay sesión de cliente activa.'], 401);
    }

    try {
        $conexion = obtenerConexion();

        $stUser = $conexion->prepare(
            'SELECT Id, NombreCompleto, CorreoElectronico FROM Usuarios WHERE Id = ? LIMIT 1'
        );
        $stUser->execute([$usuarioId]);
        $usuario = $stUser->fetch();

        if (!$usuario) {
            responderJson(['ok' => false, 'mensaje' => 'Usuario no encontrado.'], 404);
        }

        $sql = 'SELECT n.Id, n.SolicitudServicioId, n.Titulo, n.Mensaje, n.Leido, n.FechaCreacion,
                       s.Estado AS EstadoSolicitud,
                       s.DescripcionProblema,
                       s.CostoEstimado,
                       uTec.NombreCompleto AS NombreTecnico
                FROM Notificaciones n
                LEFT JOIN SolicitudesServicio s ON s.Id = n.SolicitudServicioId
                LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                WHERE n.UsuarioId = ?
                ORDER BY n.FechaCreacion DESC, n.Id DESC';

        $st = $conexion->prepare($sql);
        $st->execute([$usuarioId]);
        $rows = $st->fetchAll();

        $noLeidas = 0;
        $contadores = [
            'todas'        => 0,
            'cotizaciones' => 0,
            'en_proceso'   => 0,
            'completadas'  => 0,
        ];

        $notificaciones = [];
        foreach ($rows as $row) {
            $leida = (bool)$row['Leido'];
            if (!$leida) {
                $noLeidas++;
            }

            $categoria = clasificarNotificacion($row);
            $contadores['todas']++;
            if ($categoria === 'Cotizaciones') {
                $contadores['cotizaciones']++;
            } elseif ($categoria === 'En Proceso') {
                $contadores['en_proceso']++;
            } elseif ($categoria === 'Completadas') {
                $contadores['completadas']++;
            }

            $notificaciones[] = [
                'id'                   => (int)$row['Id'],
                'solicitud_id'         => $row['SolicitudServicioId'] ? (int)$row['SolicitudServicioId'] : null,
                'titulo'               => $row['Titulo'],
                'mensaje'              => $row['Mensaje'] ?? '',
                'leida'                => $leida,
                'fecha'                => $row['FechaCreacion'],
                'categoria'            => $categoria,
                'estado_solicitud'     => $row['EstadoSolicitud'] ?? '',
                'tecnico'              => $row['NombreTecnico'] ?? 'Técnico asignado',
                'costo_estimado'       => $row['CostoEstimado'] !== null ? (float)$row['CostoEstimado'] : null,
            ];
        }

        responderJson([
            'ok' => true,
            'usuario' => [
                'id'                       => (int)$usuario['Id'],
                'nombre'                   => $usuario['NombreCompleto'],
                'email'                    => $usuario['CorreoElectronico'],
                'notificaciones_no_leidas' => $noLeidas,
            ],
            'contadores' => array_merge($contadores, ['no_leidas' => $noLeidas]),
            'notificaciones' => $notificaciones,
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al consultar las notificaciones: ' . $e->getMessage(),
        ], 500);
    }
}

// =====================================================
// 2. MARCAR NOTIFICACIÓN(ES) COMO LEÍDA(S)
// =====================================================
if ($action === 'marcar-leida' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $usuarioId = obtenerUsuarioIdSesion();
    if (!$usuarioId) {
        responderJson(['ok' => false, 'mensaje' => 'No hay sesión de cliente activa.'], 401);
    }

    $datos = json_decode(file_get_contents('php://input'), true) ?? [];
    $todas = !empty($datos['todas']);
    $notifId = isset($datos['id']) ? (int)$datos['id'] : 0;

    if (!$todas && $notifId <= 0) {
        responderJson(['ok' => false, 'mensaje' => 'Especifica una notificación válida o todas=true.'], 422);
    }

    try {
        $conexion = obtenerConexion();

        if ($todas) {
            $st = $conexion->prepare('UPDATE Notificaciones SET Leido = 1 WHERE UsuarioId = ? AND Leido = 0');
            $st->execute([$usuarioId]);
        } else {
            $st = $conexion->prepare('UPDATE Notificaciones SET Leido = 1 WHERE Id = ? AND UsuarioId = ?');
            $st->execute([$notifId, $usuarioId]);
        }

        $stCount = $conexion->prepare('SELECT COUNT(*) FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0');
        $stCount->execute([$usuarioId]);
        $restantesNoLeidas = (int)$stCount->fetchColumn();

        responderJson([
            'ok'                       => true,
            'mensaje'                  => $todas ? 'Todas las notificaciones fueron marcadas como leídas.' : 'Notificación marcada como leída.',
            'notificaciones_no_leidas' => $restantesNoLeidas,
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al actualizar el estado de lectura: ' . $e->getMessage(),
        ], 500);
    }
}

responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
