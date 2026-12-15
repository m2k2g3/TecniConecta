<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';
$uSesion = exigirRol(['cliente']);
$idUsuario = (int)$uSesion['id'];
$pdo = obtenerConexion();

function asegurarTablasYEstadoCotizado(PDO $pdo): void {
    // 1. Garantizar tabla de historial de confirmaciones y cambios de estado
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS HistorialSolicitudes (
            Id                  INT AUTO_INCREMENT PRIMARY KEY,
            SolicitudServicioId INT NOT NULL,
            UsuarioId           INT NOT NULL,
            RolUsuario          VARCHAR(20) NOT NULL DEFAULT 'cliente',
            Accion              VARCHAR(80) NOT NULL,
            EstadoAnterior      VARCHAR(30) NULL,
            EstadoNuevo         VARCHAR(30) NOT NULL,
            Detalle             VARCHAR(500) NULL,
            FechaRegistro       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_historial_solicitud (SolicitudServicioId, FechaRegistro)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );

    // 2. Garantizar tabla de mensajería de solicitud (mismo esquema que MensajesClienteController/MensajesTecnicoController)
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS MensajesSolicitud (
            Id INT AUTO_INCREMENT PRIMARY KEY,
            SolicitudId INT NOT NULL,
            RemitenteUsuarioId INT NOT NULL,
            RemitenteRol VARCHAR(20) NOT NULL,
            Contenido TEXT NOT NULL,
            FechaEnvio DATETIME DEFAULT CURRENT_TIMESTAMP,
            Leido TINYINT(1) NOT NULL DEFAULT 0,
            INDEX idx_solicitud (SolicitudId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );

    // 3. Permitir el estado 'Cotizado' en el CHECK de SolicitudesServicio si aún no está incluido
    try {
        $stChk = $pdo->query(
            "SELECT tc.CONSTRAINT_NAME, cc.CHECK_CLAUSE
             FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
             INNER JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS cc
                 ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
                AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
             WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
               AND LOWER(tc.TABLE_NAME) = 'solicitudesservicio'
               AND tc.CONSTRAINT_TYPE = 'CHECK'"
        );
        $checks = $stChk ? $stChk->fetchAll(PDO::FETCH_ASSOC) : [];

        foreach ($checks as $chk) {
            $clause = (string)($chk['CHECK_CLAUSE'] ?? '');
            $name = (string)($chk['CONSTRAINT_NAME'] ?? '');
            if (
                stripos($clause, 'Estado') !== false &&
                stripos($clause, 'Cotizado') === false &&
                preg_match('/^[A-Za-z0-9_]+$/', $name)
            ) {
                $pdo->exec("ALTER TABLE SolicitudesServicio DROP CHECK `{$name}`");
                $pdo->exec(
                    "ALTER TABLE SolicitudesServicio ADD CONSTRAINT `{$name}`
                     CHECK (Estado IN ('Pendiente','Cotizado','Aceptado','EnProceso','Completado','Cancelado'))"
                );
            }
        }
    } catch (Throwable $e) {
        // No bloquear el flujo si el motor o permisos no permiten alterar restricciones
    }
}

function formatearMonedaCop($valor): string {
    if ($valor !== null && (float)$valor > 0) {
        return '$' . number_format((float)$valor, 0, ',', '.') . ' COP';
    }
    return 'Por cotizar';
}

function anexarHitoEspecificaciones(?string $specsActuales, string $hito): string {
    $actual = trim((string)($specsActuales ?? ''));
    $nuevo = $actual !== '' ? ($actual . ' | ' . $hito) : $hito;

    if (mb_strlen($nuevo, 'UTF-8') <= 1000) {
        return $nuevo;
    }

    $maxPrefixLen = 1000 - mb_strlen(' | ' . $hito, 'UTF-8');
    if ($maxPrefixLen > 20) {
        return mb_substr($actual, 0, $maxPrefixLen - 3, 'UTF-8') . '... | ' . $hito;
    }

    return mb_substr($hito, 0, 1000, 'UTF-8');
}

function obtenerEtiquetaRevision(string $estadoLower, bool $tienePresupuesto): string {
    switch ($estadoLower) {
        case 'cotizado':
            return 'Cotizada';
        case 'aceptado':
            return 'Aceptado';
        case 'enproceso':
            return 'En proceso';
        case 'completado':
            return 'Completado';
        case 'cancelado':
            return 'Cancelado';
        default:
            return $tienePresupuesto ? 'Cotizada' : 'En revisión';
    }
}

asegurarTablasYEstadoCotizado($pdo);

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
        $historialPorSolicitud = [];

        if ($clienteId > 0) {
            $stSol = $pdo->prepare(
                "SELECT s.Id, c.Nombre AS categoria, s.DescripcionProblema AS descripcion,
                        s.Especificaciones AS especificaciones,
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

            if (!empty($rows)) {
                $ids = array_map(static fn($r) => (int)$r['Id'], $rows);
                $placeholders = implode(',', array_fill(0, count($ids), '?'));
                $stHist = $pdo->prepare(
                    "SELECT Id, SolicitudServicioId, RolUsuario, Accion, EstadoAnterior, EstadoNuevo, Detalle, FechaRegistro
                     FROM HistorialSolicitudes
                     WHERE SolicitudServicioId IN ({$placeholders})
                     ORDER BY FechaRegistro DESC, Id DESC"
                );
                $stHist->execute($ids);
                foreach ($stHist->fetchAll() as $h) {
                    $solId = (int)$h['SolicitudServicioId'];
                    $historialPorSolicitud[$solId][] = [
                        'id'              => (int)$h['Id'],
                        'rol'             => $h['RolUsuario'] ?? 'cliente',
                        'accion'          => $h['Accion'] ?? '',
                        'estado_anterior' => $h['EstadoAnterior'] ?? '',
                        'estado_nuevo'    => $h['EstadoNuevo'] ?? '',
                        'detalle'         => $h['Detalle'] ?? '',
                        'fecha'           => $h['FechaRegistro'] ?? '',
                    ];
                }
            }
        }

        $pendientes = 0;
        $cotizadas = 0;
        $enProceso = 0;
        $solicitudes = [];

        foreach ($rows as $r) {
            $solId = (int)$r['Id'];
            $estadoRaw = trim((string)($r['estado'] ?? 'Pendiente'));
            $estadoLower = strtolower($estadoRaw);
            $tienePresupuesto = $r['presupuesto'] !== null && (float)$r['presupuesto'] > 0;

            if ($estadoLower === 'aceptado' || $estadoLower === 'enproceso') {
                $enProceso++;
            } elseif ($estadoLower === 'cotizado') {
                $cotizadas++;
            } elseif ($estadoLower !== 'completado' && $estadoLower !== 'cancelado') {
                $pendientes++;
            }

            $presupuestoTexto = formatearMonedaCop($r['presupuesto']);

            $solicitudes[] = [
                'id'               => $solId,
                'titulo'           => $r['categoria'] ?? 'Servicio Técnico',
                'descripcion'      => $r['descripcion'] ?? '',
                'especificaciones' => $r['especificaciones'] ?? '',
                'profesional'      => $r['profesional'] ?? 'Por asignar',
                'metodo_pago'      => $r['metodo_pago'] ?? 'Por acordar',
                'categoria'        => $r['categoria'] ?? '',
                'modalidad'        => $r['modalidad'] ?? 'Domicilio',
                'fecha_hora'       => $r['fecha_hora'] ?? '',
                'direccion'        => $r['direccion'] ?? '',
                'presupuesto'      => $presupuestoTexto,
                'presupuesto_valor'=> $r['presupuesto'] !== null ? (float)$r['presupuesto'] : 0.0,
                'estado'           => $estadoRaw !== '' ? $estadoRaw : 'Pendiente',
                'estado_revision'  => obtenerEtiquetaRevision($estadoLower, $tienePresupuesto),
                'puede_aprobar'    => ($estadoLower === 'cotizado'),
                'historial'        => $historialPorSolicitud[$solId] ?? [],
                'imagen'           => '../../assets/img/logo.png',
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

if ($action === 'aprobar' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $solicitudId = isset($input['solicitud_id']) ? (int)$input['solicitud_id'] : 0;
    if ($solicitudId <= 0) {
        responderJson(['ok' => false, 'mensaje' => 'Identificador de solicitud no válido.'], 422);
    }

    try {
        $stCliente = $pdo->prepare(
            'SELECT u.NombreCompleto, c.Id AS ClienteId
             FROM Usuarios u
             INNER JOIN Clientes c ON c.UsuarioId = u.Id
             WHERE u.Id = ?
             LIMIT 1'
        );
        $stCliente->execute([$idUsuario]);
        $clienteInfo = $stCliente->fetch();

        if (!$clienteInfo) {
            responderJson(['ok' => false, 'mensaje' => 'No se encontró el perfil de cliente para esta sesión.'], 403);
        }

        $clienteId = (int)$clienteInfo['ClienteId'];
        $nombreCliente = trim((string)($clienteInfo['NombreCompleto'] ?? 'Cliente'));

        $pdo->beginTransaction();

        $stSol = $pdo->prepare(
            "SELECT s.Id, s.ClienteId, s.TecnicoId, s.Estado, s.CostoEstimado,
                    s.Especificaciones, s.TipoServicio, s.Direccion, s.FechaProgramada,
                    c.Nombre AS CategoriaNombre,
                    t.UsuarioId AS TecnicoUsuarioId,
                    ut.NombreCompleto AS NombreTecnico
             FROM SolicitudesServicio s
             INNER JOIN Categorias c ON c.Id = s.CategoriaId
             LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
             LEFT JOIN Usuarios ut ON ut.Id = t.UsuarioId
             WHERE s.Id = ? AND s.ClienteId = ?
             LIMIT 1
             FOR UPDATE"
        );
        $stSol->execute([$solicitudId, $clienteId]);
        $solicitud = $stSol->fetch();

        if (!$solicitud) {
            $pdo->rollBack();
            responderJson(['ok' => false, 'mensaje' => 'La solicitud no existe o no pertenece a tu cuenta.'], 404);
        }

        $estadoActual = trim((string)($solicitud['Estado'] ?? ''));
        $estadoActualLower = strtolower($estadoActual);

        if ($estadoActualLower === 'aceptado') {
            $pdo->rollBack();
            responderJson(['ok' => false, 'mensaje' => 'Esta cotización ya fue aprobada anteriormente.'], 409);
        }

        if ($estadoActualLower !== 'cotizado') {
            $pdo->rollBack();
            responderJson([
                'ok' => false,
                'mensaje' => 'Solo puedes aprobar solicitudes que se encuentren en estado Cotizado.'
            ], 422);
        }

        $presupuestoTexto = formatearMonedaCop($solicitud['CostoEstimado']);
        $categoriaNombre = trim((string)($solicitud['CategoriaNombre'] ?? 'Servicio Técnico'));
        $modalidad = trim((string)($solicitud['TipoServicio'] ?? 'Domicilio'));
        $direccion = trim((string)($solicitud['Direccion'] ?? ''));
        $nombreTecnico = trim((string)($solicitud['NombreTecnico'] ?? 'Técnico asignado'));
        $tecnicoUsuarioId = (int)($solicitud['TecnicoUsuarioId'] ?? 0);

        $ahora = (string)$pdo->query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')")->fetchColumn();
        $fechaLegible = (string)$pdo->query("SELECT DATE_FORMAT(NOW(), '%d/%m/%Y %H:%i')")->fetchColumn();
        $hitoConfirmacion = "Confirmación cliente: Cotización aprobada ({$presupuestoTexto}) el {$fechaLegible}";
        $especificacionesActualizadas = anexarHitoEspecificaciones($solicitud['Especificaciones'] ?? '', $hitoConfirmacion);

        // 2. Actualizar estado a 'Aceptado' en base de datos
        $stUpd = $pdo->prepare(
            "UPDATE SolicitudesServicio
             SET Estado = 'Aceptado',
                 Especificaciones = ?
             WHERE Id = ? AND ClienteId = ? AND LOWER(TRIM(Estado)) = 'cotizado'"
        );
        $stUpd->execute([$especificacionesActualizadas, $solicitudId, $clienteId]);

        if ($stUpd->rowCount() < 1) {
            $pdo->rollBack();
            responderJson(['ok' => false, 'mensaje' => 'No fue posible actualizar el estado de la solicitud.'], 409);
        }

        // 3. Notificar al técnico para que proceda con la visita o trabajo
        $notificacionTecnicoEnviada = false;
        if ($tecnicoUsuarioId > 0) {
            $tituloTec = mb_substr("Cotización aprobada - Orden #{$solicitudId}", 0, 150, 'UTF-8');
            $lugarTexto = $modalidad === 'Local'
                ? 'en taller/local'
                : ($direccion !== '' ? "en {$direccion}" : 'a domicilio');
            $mensajeTec = mb_substr(
                "El cliente {$nombreCliente} aprobó tu cotización de {$presupuestoTexto} para {$categoriaNombre} ({$lugarTexto}). Puedes proceder con la visita o ejecución del trabajo.",
                0,
                500,
                'UTF-8'
            );

            $stNotifTec = $pdo->prepare(
                'INSERT INTO Notificaciones (UsuarioId, SolicitudServicioId, Titulo, Mensaje, Leido)
                 VALUES (?, ?, ?, ?, 0)'
            );
            $stNotifTec->execute([$tecnicoUsuarioId, $solicitudId, $tituloTec, $mensajeTec]);

            $msgChatTec = "[Notificación de Aprobación - Orden #{$solicitudId}] El cliente {$nombreCliente} aprobó la cotización por {$presupuestoTexto}. Puedes proceder con la visita o trabajo programado.";
            $stChatTec = $pdo->prepare(
                "INSERT INTO MensajesSolicitud (SolicitudId, RemitenteUsuarioId, RemitenteRol, Contenido)
                 VALUES (?, ?, 'cliente', ?)"
            );
            $stChatTec->execute([$solicitudId, $idUsuario, $msgChatTec]);

            $notificacionTecnicoEnviada = true;
        }

        // 4. Registrar confirmación en el historial (tabla de historial + registro leído en notificaciones del cliente)
        $detalleHistorial = mb_substr(
            "Cliente {$nombreCliente} aprobó la cotización ({$presupuestoTexto}) para {$categoriaNombre}. Técnico {$nombreTecnico} notificado para proceder con la visita o trabajo.",
            0,
            500,
            'UTF-8'
        );

        $stHist = $pdo->prepare(
            'INSERT INTO HistorialSolicitudes
                (SolicitudServicioId, UsuarioId, RolUsuario, Accion, EstadoAnterior, EstadoNuevo, Detalle, FechaRegistro)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stHist->execute([
            $solicitudId,
            $idUsuario,
            'cliente',
            'Aprobación de cotización',
            $estadoActual,
            'Aceptado',
            $detalleHistorial,
            $ahora
        ]);
        $historialId = (int)$pdo->lastInsertId();

        $tituloCli = mb_substr("Confirmación registrada - Orden #{$solicitudId}", 0, 150, 'UTF-8');
        $mensajeCli = mb_substr(
            "Aprobaste la cotización de {$presupuestoTexto} para {$categoriaNombre}. El técnico {$nombreTecnico} fue notificado para proceder con la visita o trabajo.",
            0,
            500,
            'UTF-8'
        );
        $stNotifCli = $pdo->prepare(
            'INSERT INTO Notificaciones (UsuarioId, SolicitudServicioId, Titulo, Mensaje, Leido)
             VALUES (?, ?, ?, ?, 1)'
        );
        $stNotifCli->execute([$idUsuario, $solicitudId, $tituloCli, $mensajeCli]);

        $pdo->commit();

        responderJson([
            'ok' => true,
            'mensaje' => "Cotización #{$solicitudId} aprobada correctamente. El técnico fue notificado y la confirmación quedó registrada en el historial.",
            'solicitud_id' => $solicitudId,
            'estado' => 'Aceptado',
            'notificacion_tecnico' => $notificacionTecnicoEnviada,
            'confirmacion' => [
                'id'              => $historialId,
                'accion'          => 'Aprobación de cotización',
                'estado_anterior' => $estadoActual,
                'estado_nuevo'    => 'Aceptado',
                'detalle'         => $detalleHistorial,
                'fecha'           => $ahora,
            ],
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        responderJson(['ok' => false, 'mensaje' => 'Error al aprobar la cotización en la base de datos.'], 500);
    }
}

responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
