<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';
$uSesion = exigirRol(['cliente']);
$idUsuario = (int)$uSesion['id'];
$pdo = obtenerConexion();

if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $stUser = $pdo->prepare(
            'SELECT u.Id, u.NombreCompleto, u.CorreoElectronico, c.Id AS ClienteId
             FROM Usuarios u
             LEFT JOIN Clientes c ON c.UsuarioId = u.Id
             WHERE u.Id = ?
             LIMIT 1'
        );
        $stUser->execute([$idUsuario]);
        $usuario = $stUser->fetch();

        if (!$usuario) {
            responderJson(['ok' => false, 'mensaje' => 'Usuario no encontrado.'], 404);
        }

        $stNotif = $pdo->prepare('SELECT COUNT(*) FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0');
        $stNotif->execute([$idUsuario]);
        $noLeidas = (int)$stNotif->fetchColumn();

        $clienteId = (int)($usuario['ClienteId'] ?? 0);
        $rows = [];
        if ($clienteId > 0) {
            $stSol = $pdo->prepare(
                "SELECT s.Id, c.Nombre AS categoria, s.DescripcionProblema AS descripcion,
                        ut.NombreCompleto AS profesional, s.MetodoPago AS metodo_pago,
                        s.TipoServicio AS modalidad, s.FechaProgramada AS fecha_hora,
                        s.Direccion AS direccion, s.CostoEstimado AS presupuesto,
                        s.Estado AS estado
                 FROM SolicitudesServicio s
                 INNER JOIN Categorias c ON c.Id = s.CategoriaId
                 LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                 LEFT JOIN Usuarios ut ON ut.Id = t.UsuarioId
                 WHERE s.ClienteId = ?
                 ORDER BY s.Id DESC"
            );
            $stSol->execute([$clienteId]);
            $rows = $stSol->fetchAll();
        }

        $pendientes = 0;
        $cotizadas = 0;
        $enProceso = 0;
        $solicitudes = [];

        foreach ($rows as $r) {
            $estadoLower = strtolower(trim((string)($r['estado'] ?? 'pendiente')));
            $tienePresupuesto = $r['presupuesto'] !== null && (float)$r['presupuesto'] > 0;

            if ($estadoLower === 'aceptado' || $estadoLower === 'enproceso') {
                $enProceso++;
            } elseif ($estadoLower === 'pendiente' && $tienePresupuesto) {
                $cotizadas++;
            } elseif ($estadoLower !== 'completado' && $estadoLower !== 'cancelado') {
                $pendientes++;
            }

            $presupuestoTexto = $tienePresupuesto
                ? '$' . number_format((float)$r['presupuesto'], 0, ',', '.') . ' COP'
                : 'Por cotizar';

            $solicitudes[] = [
                'id'              => (int)$r['Id'],
                'titulo'          => $r['categoria'] ?? 'Servicio Técnico',
                'descripcion'     => $r['descripcion'] ?? '',
                'profesional'     => $r['profesional'] ?? 'Por asignar',
                'metodo_pago'     => $r['metodo_pago'] ?? 'Por acordar',
                'categoria'       => $r['categoria'] ?? '',
                'modalidad'       => $r['modalidad'] ?? 'Domicilio',
                'fecha_hora'      => $r['fecha_hora'] ?? '',
                'direccion'       => $r['direccion'] ?? '',
                'presupuesto'     => $presupuestoTexto,
                'estado'          => $r['estado'] ?? 'Pendiente',
                'estado_revision' => $tienePresupuesto ? 'Cotizada' : 'En revisión',
                'imagen'          => '../../assets/img/logo.png',
            ];
        }

        responderJson([
            'ok' => true,
            'usuario' => [
                'id'                       => (int)$usuario['Id'],
                'nombre'                   => $usuario['NombreCompleto'],
                'email'                    => $usuario['CorreoElectronico'] ?? '',
                'notificaciones_no_leidas' => $noLeidas,
            ],
            'contadores' => [
                'total'      => count($solicitudes),
                'pendientes' => $pendientes,
                'cotizadas'  => $cotizadas,
                'en_proceso' => $enProceso,
            ],
            'solicitudes' => $solicitudes,
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al consultar las solicitudes del cliente.'], 500);
    }
}

responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
