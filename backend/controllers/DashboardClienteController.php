<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../helpers/TarifasHelper.php';

iniciarSesionSegura();

$action = $_GET['action'] ?? '';

function obtenerIdUsuarioActivo(): ?int {
    $u = usuarioActual();
    if ($u && !empty($u['id'])) {
        return (int)$u['id'];
    }
    $legacyId = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;
    return $legacyId ? (int)$legacyId : null;
}

if ($action === 'resumen' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idUsuario = obtenerIdUsuarioActivo();

    if (!$idUsuario) {
        responderJson([
            'ok' => false,
            'mensaje' => 'No hay sesión activa.'
        ], 401);
    }

    try {
        $conexion = obtenerConexion();

        $stmtUser = $conexion->prepare(
            'SELECT Id, NombreCompleto, CorreoElectronico, Rol, Direccion, UrlFotoPerfil
             FROM Usuarios
             WHERE Id = ?
             LIMIT 1'
        );
        $stmtUser->execute([$idUsuario]);
        $usuario = $stmtUser->fetch();

        if (!$usuario) {
            responderJson([
                'ok' => false,
                'mensaje' => 'Usuario no encontrado.'
            ], 404);
        }

        $rol = strtolower(trim((string)$usuario['Rol']));
        $esTecnico = ($rol === 'tecnico');

        // Notificaciones no leídas
        $stmtNotif = $conexion->prepare(
            'SELECT COUNT(*) AS total FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0'
        );
        $stmtNotif->execute([$idUsuario]);
        $notifRow = $stmtNotif->fetch();
        $noLeidas = $notifRow ? (int)$notifRow['total'] : 0;

        // Solicitudes del cliente (solo si tiene perfil de cliente)
        $solicitudesFormateadas = [];
        $enCurso = 0;
        $completados = 0;

        if (!$esTecnico) {
            $stmtCliente = $conexion->prepare('SELECT Id FROM Clientes WHERE UsuarioId = ? LIMIT 1');
            $stmtCliente->execute([$idUsuario]);
            $cliente = $stmtCliente->fetch();

            if ($cliente) {
                $stmtSol = $conexion->prepare(
                    'SELECT s.Id, c.Nombre AS servicio, s.Direccion, uTec.NombreCompleto AS tecnico_asignado,
                            s.FechaProgramada, s.CostoEstimado, s.Estado
                     FROM SolicitudesServicio s
                     JOIN Categorias c ON c.Id = s.CategoriaId
                     LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                     LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                     WHERE s.ClienteId = ?
                     ORDER BY s.Id DESC
                     LIMIT 10'
                );
                $stmtSol->execute([(int)$cliente['Id']]);
                $rows = $stmtSol->fetchAll();

                foreach ($rows as $row) {
                    $estadoLower = strtolower(trim((string)($row['Estado'] ?? '')));
                    if ($estadoLower === 'completado') {
                        $completados++;
                    } elseif ($estadoLower !== 'cancelado') {
                        $enCurso++;
                    }

                    $costo = $row['CostoEstimado'] !== null
                        ? '$' . number_format((float)$row['CostoEstimado'], 0, ',', '.') . ' COP'
                        : '$0 COP';

                    $solicitudesFormateadas[] = [
                        'id'               => (int)$row['Id'],
                        'servicio'         => $row['servicio'] ?? '',
                        'direccion'        => $row['Direccion'] ?? '',
                        'tecnico_asignado' => $row['tecnico_asignado'] ?? 'Por asignar',
                        'fecha_programada' => $row['FechaProgramada'] ?? '',
                        'costo_estimado'   => $costo,
                        'estado'           => $row['Estado'] ?? 'Pendiente'
                    ];
                }
            }
        }

        // Catálogo de técnicos verificados
        $stmtTec = $conexion->query(
            'SELECT t.Id, u.NombreCompleto AS tecnico, u.Ciudad AS ciudad, u.UrlFotoPerfil AS avatar,
                    c.Nombre AS especialidad, t.AnosExperiencia,
                    e.CalificacionPromedio AS calificacion,
                    COALESCE(e.TotalResenas, 0) AS total_resenas,
                    t.ServiciosOfrecidos AS descripcion, t.PrecioBaseVisita, t.TarifaPorHoraMax,
                    t.TieneUbicacionFisica, t.DireccionFisica, t.NotasExpectativaPago
             FROM Tecnicos t
             JOIN Usuarios u ON u.Id = t.UsuarioId
             JOIN Categorias c ON c.Id = t.CategoriaId
             LEFT JOIN vw_EstadisticasTecnico e ON e.TecnicoId = t.Id
             WHERE t.EstadoVerificacion = "Verificado" AND u.EstaActivo = 1
             ORDER BY calificacion DESC, t.Id ASC
             LIMIT 12'
        );
        $serviciosRows = $stmtTec->fetchAll();

        $serviciosFormateados = array_map(function ($t) {
            $anos = (int)($t['AnosExperiencia'] ?? 0);
            $totalResenas = (int)($t['total_resenas'] ?? 0);
            $promedio = $totalResenas > 0 && $t['calificacion'] !== null
                ? (float)$t['calificacion']
                : null;
            $calif = $promedio !== null
                ? number_format($promedio, 1, '.', '')
                : null;
            $resumenTarifas = formatearResumenTarifasPublico($t);

            return array_merge([
                'id'             => (int)$t['Id'],
                'id_tecnico'     => (int)$t['Id'],
                'nombre'         => $t['tecnico'] ?? '',
                'categoria'      => $t['especialidad'] ?? '',
                'anos_experiencia' => $anos,
                'precio_base_visita' => (float)($t['PrecioBaseVisita'] ?? 0),
                'tiene_ubicacion_fisica' => (int)$resumenTarifas['tiene_ubicacion_fisica'],
                'direccion_fisica' => $resumenTarifas['direccion_fisica'],
                'promedio_calificacion' => $promedio,
                'especialidad'   => $t['especialidad'] ?? '',
                'calificacion'   => $calif,
                'total_resenas'  => $totalResenas,
                'experiencia'    => $anos . ' años exp.',
                'tecnico'        => $t['tecnico'] ?? '',
                'ciudad'         => $t['ciudad'] ?? 'Duitama',
                'avatar'         => $t['avatar'] ?? '',
                'descripcion'    => $t['descripcion'] ?? 'Servicios técnicos profesionales.',
            ], $resumenTarifas);
        }, $serviciosRows);

        responderJson([
            'ok' => true,
            'usuario' => [
                'id'                       => (int)$usuario['Id'],
                'nombre'                   => $usuario['NombreCompleto'],
                'email'                    => $usuario['CorreoElectronico'] ?? '',
                'direccion'                => $usuario['Direccion'] ?? '',
                'fotoPerfil'               => $usuario['UrlFotoPerfil'] ?? '',
                'rol'                      => $rol,
                'es_tecnico'               => $esTecnico,
                'notificaciones_no_leidas' => $noLeidas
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
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al cargar el resumen del panel.'
        ], 500);
    }
}

if ($action === 'detalleSolicitud' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idSolicitud = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    $idUsuario   = obtenerIdUsuarioActivo();

    if (!$idUsuario || $idSolicitud <= 0) {
        responderJson(['ok' => false, 'mensaje' => 'Solicitud inválida.'], 400);
    }

    try {
        $conexion = obtenerConexion();
        $stmt = $conexion->prepare(
            'SELECT s.*
             FROM SolicitudesServicio s
             JOIN Clientes cl ON cl.Id = s.ClienteId
             WHERE s.Id = ? AND cl.UsuarioId = ?
             LIMIT 1'
        );
        $stmt->execute([$idSolicitud, $idUsuario]);
        $detalle = $stmt->fetch() ?: null;

        responderJson([
            'ok' => (bool)$detalle,
            'detalle' => $detalle
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al consultar el detalle.'], 500);
    }
}

responderJson([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
], 404);
