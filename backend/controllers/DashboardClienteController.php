<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';
$uSesion = exigirRol(['cliente']);
$idUsuario = (int)$uSesion['id'];
$pdo = obtenerConexion();

if ($action === 'resumen' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $stUser = $pdo->prepare(
            'SELECT u.Id, u.NombreCompleto, u.CorreoElectronico, u.Direccion, c.Id AS ClienteId
             FROM Usuarios u
             LEFT JOIN Clientes c ON c.UsuarioId = u.Id
             WHERE u.Id = ?
             LIMIT 1'
        );
        $stUser->execute([$idUsuario]);
        $usuario = $stUser->fetch();

        if (!$usuario) {
            responderJson(['ok' => false, 'mensaje' => 'Cliente no encontrado.'], 404);
        }

        $stNotif = $pdo->prepare('SELECT COUNT(*) FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0');
        $stNotif->execute([$idUsuario]);
        $noLeidas = (int)$stNotif->fetchColumn();

        $clienteId = (int)($usuario['ClienteId'] ?? 0);
        $solicitudesRows = [];
        if ($clienteId > 0) {
            $stSol = $pdo->prepare(
                "SELECT s.Id, c.Nombre AS servicio, s.Direccion, ut.NombreCompleto AS tecnico_asignado,
                        s.FechaProgramada, s.CostoEstimado, s.Estado
                 FROM SolicitudesServicio s
                 INNER JOIN Categorias c ON c.Id = s.CategoriaId
                 LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                 LEFT JOIN Usuarios ut ON ut.Id = t.UsuarioId
                 WHERE s.ClienteId = ?
                 ORDER BY s.Id DESC
                 LIMIT 10"
            );
            $stSol->execute([$clienteId]);
            $solicitudesRows = $stSol->fetchAll();
        }

        $enCurso = 0;
        $completados = 0;
        $solicitudesFormateadas = [];

        foreach ($solicitudesRows as $row) {
            $estadoLower = strtolower(trim((string)($row['Estado'] ?? '')));
            if ($estadoLower === 'completado') {
                $completados++;
            } elseif ($estadoLower !== 'cancelado') {
                $enCurso++;
            }

            $costo = $row['CostoEstimado'] !== null
                ? '$' . number_format((float)$row['CostoEstimado'], 0, ',', '.') . ' COP'
                : 'Por cotizar';

            $solicitudesFormateadas[] = [
                'id'               => (int)$row['Id'],
                'servicio'         => $row['servicio'] ?? '',
                'direccion'        => $row['Direccion'] ?? '',
                'tecnico_asignado' => $row['tecnico_asignado'] ?? 'Por asignar',
                'fecha_programada' => $row['FechaProgramada'] ?? '',
                'costo_estimado'   => $costo,
                'estado'           => $row['Estado'] ?? 'Pendiente',
            ];
        }

        $stServ = $pdo->query(
            "SELECT t.Id AS id,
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
        $serviciosRows = $stServ->fetchAll();

        $serviciosFormateados = array_map(function ($t) {
            $precio = isset($t['tarifa_visita']) ? '$' . number_format((float)$t['tarifa_visita'], 0, ',', '.') . ' COP' : '$0 COP';
            $exp = isset($t['experiencia']) ? ((int)$t['experiencia'] . ' años exp.') : '';
            return [
                'id'            => (int)$t['id'],
                'id_tecnico'    => (int)$t['id'],
                'categoria'     => $t['categoria'] ?? '',
                'especialidad'  => $t['especialidad'] ?? '',
                'ciudad'        => $t['ciudad'] ?? '',
                'calificacion'  => number_format((float)($t['calificacion'] ?? 4.8), 1, ',', ''),
                'experiencia'   => $exp,
                'tecnico'       => $t['tecnico'] ?? '',
                'descripcion'   => $t['descripcion'] ?? '',
                'tarifa_visita' => $precio,
                'aprobado'      => true,
            ];
        }, $serviciosRows);

        responderJson([
            'ok' => true,
            'usuario' => [
                'id'                       => (int)$usuario['Id'],
                'nombre'                   => $usuario['NombreCompleto'],
                'email'                    => $usuario['CorreoElectronico'] ?? '',
                'direccion'                => $usuario['Direccion'] ?? '',
                'notificaciones_no_leidas' => $noLeidas,
            ],
            'estadisticas' => [
                'en_curso'          => $enCurso,
                'completados'       => $completados,
                'total_solicitudes' => count($solicitudesFormateadas),
            ],
            'solicitudes_recientes'  => $solicitudesFormateadas,
            'servicios_recomendados' => $serviciosFormateados,
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al cargar el resumen del panel de cliente.'], 500);
    }
}

if ($action === 'detalleSolicitud' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idSolicitud = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($idSolicitud <= 0) {
        responderJson(['ok' => false, 'mensaje' => 'Solicitud inválida.'], 400);
    }

    try {
        $st = $pdo->prepare(
            'SELECT s.*
             FROM SolicitudesServicio s
             INNER JOIN Clientes c ON c.Id = s.ClienteId
             WHERE s.Id = ? AND c.UsuarioId = ?
             LIMIT 1'
        );
        $st->execute([$idSolicitud, $idUsuario]);
        $detalle = $st->fetch() ?: null;

        responderJson([
            'ok'      => (bool)$detalle,
            'detalle' => $detalle,
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al consultar el detalle.'], 500);
    }
}

responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
