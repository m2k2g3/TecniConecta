<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$admin = exigirRol(['admin']);
$action = $_GET['action'] ?? '';
$pdo = obtenerConexion();

function asegurarTablaHistorialSolicitudes(PDO $pdo): void {
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS HistorialSolicitudes (
            Id INT AUTO_INCREMENT PRIMARY KEY,
            SolicitudServicioId INT NOT NULL,
            UsuarioId INT NOT NULL,
            RolUsuario VARCHAR(20) NOT NULL,
            Accion VARCHAR(80) NOT NULL,
            EstadoAnterior VARCHAR(30) NULL,
            EstadoNuevo VARCHAR(30) NOT NULL,
            Detalle VARCHAR(500) NULL,
            FechaRegistro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_historial_solicitud (SolicitudServicioId, FechaRegistro)
        ) ENGINE=InnoDB"
    );
}

function filtrosSolicitudesAdmin(array &$params): string {
    $where = ['1 = 1'];
    $q = ltrim(trim((string)($_GET['q'] ?? '')), '#');
    if ($q !== '') {
        $columns = ['CAST(s.Id AS CHAR)', 'uCli.NombreCompleto', 'uCli.CorreoElectronico', 'uCli.Telefono', 's.Direccion', 'uTec.NombreCompleto', 'c.Nombre', 's.DescripcionProblema'];
        $search = [];
        foreach ($columns as $index => $column) {
            $key = ':q' . $index;
            $search[] = $column . ' LIKE ' . $key;
            $params[$key] = '%' . $q . '%';
        }
        $where[] = '(' . implode(' OR ', $search) . ')';
    }

    $estado = trim((string)($_GET['estado'] ?? ''));
    if ($estado !== '' && strtolower($estado) !== 'todos') {
        $where[] = 's.Estado = :estado';
        $params[':estado'] = $estado;
    }

    foreach (['cliente' => 'uCli.NombreCompleto', 'tipo_servicio' => 's.TipoServicio'] as $key => $column) {
        $value = trim((string)($_GET[$key] ?? ''));
        if ($value !== '') {
            $where[] = $column . ' LIKE :' . $key;
            $params[':' . $key] = '%' . $value . '%';
        }
    }

    foreach (['fecha_desde' => '>=', 'fecha_hasta' => '<='] as $key => $operator) {
        $value = trim((string)($_GET[$key] ?? ''));
        if ($value !== '') {
            $date = DateTime::createFromFormat('Y-m-d', $value);
            if (!$date || $date->format('Y-m-d') !== $value) {
                responderJson(['ok' => false, 'mensaje' => 'El rango de fechas no es válido.'], 422);
            }
            $param = ':' . $key;
            $where[] = 'DATE(s.FechaCreacion) ' . $operator . ' ' . $param;
            $params[$param] = $value;
        }
    }

    return implode(' AND ', $where);
}

function sqlListadoSolicitudesAdmin(string $where): string {
    return "SELECT s.Id AS id, s.FechaCreacion AS fecha, s.FechaProgramada AS fecha_programada,
                   s.Direccion AS direccion, s.TipoServicio AS modalidad, c.Nombre AS especialidad,
                   s.DescripcionProblema AS problema, s.Especificaciones AS especificaciones,
                   s.NivelUrgencia AS urgencia, s.CostoEstimado AS costo, s.MetodoPago AS metodo_pago,
                   s.Estado AS estado, uCli.NombreCompleto AS cliente_nombre,
                   uCli.CorreoElectronico AS cliente_email, uCli.Telefono AS cliente_telefono,
                   uCli.Ciudad AS cliente_ciudad, uTec.NombreCompleto AS tecnico_nombre,
                   uTec.CorreoElectronico AS tecnico_email
            FROM SolicitudesServicio s
            INNER JOIN Clientes cl ON cl.Id = s.ClienteId
            INNER JOIN Usuarios uCli ON uCli.Id = cl.UsuarioId
            INNER JOIN Categorias c ON c.Id = s.CategoriaId
            LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
            LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
            WHERE {$where}";
}

function filaSolicitudAdmin(array $row): array {
    $fecha = $row['fecha'] ?? '';
    $timestamp = $fecha ? strtotime((string)$fecha) : false;
    $row['fecha_formateada'] = $timestamp ? date('d/m/Y', $timestamp) : '';
    $row['hora_formateada'] = $timestamp ? date('h:i a', $timestamp) : '';
    $row['costo'] = $row['costo'] !== null ? (float)$row['costo'] : null;
    return $row;
}

function csvSolicitudCell($value): string {
    $value = (string)($value ?? '');
    return preg_match('/^[\s]*[=+\-@]/u', $value) ? "'" . $value : $value;
}

try {
    if ($action === 'clientes' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->query(
            "SELECT c.Id AS id, u.NombreCompleto AS nombre
             FROM Clientes c INNER JOIN Usuarios u ON u.Id = c.UsuarioId
             WHERE u.Rol = 'Cliente' ORDER BY u.NombreCompleto ASC"
        );
        responderJson(['ok' => true, 'clientes' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $params = [];
        $where = filtrosSolicitudesAdmin($params);
        $count = $pdo->prepare(
            'SELECT COUNT(*) FROM SolicitudesServicio s
             INNER JOIN Clientes cl ON cl.Id = s.ClienteId
             INNER JOIN Usuarios uCli ON uCli.Id = cl.UsuarioId
             INNER JOIN Categorias c ON c.Id = s.CategoriaId
             LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
             LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
             WHERE ' . $where
        );
        $count->execute($params);
        $total = (int)$count->fetchColumn();

        $pageSize = min(100, max(5, (int)($_GET['per_page'] ?? 10)));
        $pages = max(1, (int)ceil($total / $pageSize));
        $page = min(max(1, (int)($_GET['page'] ?? 1)), $pages);
        $offset = ($page - 1) * $pageSize;
        $stmt = $pdo->prepare(sqlListadoSolicitudesAdmin($where) . ' ORDER BY s.FechaCreacion DESC, s.Id DESC LIMIT ' . $pageSize . ' OFFSET ' . $offset);
        $stmt->execute($params);
        $rows = array_map('filaSolicitudAdmin', $stmt->fetchAll(PDO::FETCH_ASSOC));

        responderJson([
            'ok' => true,
            'admin' => ['nombre' => $admin['nombre']],
            'solicitudes' => $rows,
            'paginacion' => ['pagina' => $page, 'por_pagina' => $pageSize, 'total' => $total, 'paginas' => $pages]
        ]);
    }

    if ($action === 'detalle' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id < 1) responderJson(['ok' => false, 'mensaje' => 'Solicitud inválida.'], 400);

        $stmt = $pdo->prepare(sqlListadoSolicitudesAdmin('s.Id = ?') . ' LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) responderJson(['ok' => false, 'mensaje' => 'Solicitud no encontrada.'], 404);

        asegurarTablaHistorialSolicitudes($pdo);
        $hist = $pdo->prepare(
            'SELECT a.EstadoAnterior AS estado_anterior, a.EstadoNuevo AS estado_nuevo,
                    a.Detalle AS observacion, a.Accion AS accion, a.RolUsuario AS rol,
                    a.FechaRegistro AS fecha,
                    u.NombreCompleto AS administrador
             FROM HistorialSolicitudes a
             LEFT JOIN Usuarios u ON u.Id = a.UsuarioId
             WHERE a.SolicitudServicioId = ? ORDER BY a.FechaRegistro DESC, a.Id DESC'
        );
        $hist->execute([$id]);
        responderJson([
            'ok' => true,
            'solicitud' => filaSolicitudAdmin($row),
            'historial' => $hist->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    if ($action === 'exportar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        asegurarTablaHistorialSolicitudes($pdo);
        $params = [];
        $where = filtrosSolicitudesAdmin($params);
        $stmt = $pdo->prepare(
            "SELECT s.Id AS id, s.FechaCreacion AS fecha, s.FechaProgramada AS fecha_programada,
                    s.Direccion AS direccion, s.TipoServicio AS modalidad, c.Nombre AS especialidad,
                    s.DescripcionProblema AS problema, s.Especificaciones AS especificaciones,
                    s.NivelUrgencia AS urgencia, s.CostoEstimado AS costo, s.MetodoPago AS metodo_pago,
                    s.Estado AS estado, uCli.NombreCompleto AS cliente_nombre,
                    uCli.CorreoElectronico AS cliente_email, uCli.Telefono AS cliente_telefono,
                    uCli.Ciudad AS cliente_ciudad, uTec.NombreCompleto AS tecnico_nombre,
                    uTec.CorreoElectronico AS tecnico_email, h.FechaRegistro AS auditoria_fecha,
                    h.Accion AS auditoria_accion, h.EstadoAnterior AS auditoria_anterior,
                    h.EstadoNuevo AS auditoria_nuevo, h.RolUsuario AS auditoria_rol,
                    h.Detalle AS auditoria_detalle, ua.NombreCompleto AS auditoria_actor
             FROM SolicitudesServicio s
             INNER JOIN Clientes cl ON cl.Id = s.ClienteId
             INNER JOIN Usuarios uCli ON uCli.Id = cl.UsuarioId
             INNER JOIN Categorias c ON c.Id = s.CategoriaId
             LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
             LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
             LEFT JOIN HistorialSolicitudes h ON h.SolicitudServicioId = s.Id
             LEFT JOIN Usuarios ua ON ua.Id = h.UsuarioId
             WHERE {$where}
             ORDER BY s.FechaCreacion DESC, s.Id DESC, h.FechaRegistro ASC"
        );
        $stmt->execute($params);
        header_remove('Content-Type');
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="ordenes-servicio-' . date('Y-m-d') . '.csv"');
        echo "\xEF\xBB\xBF";
        $out = fopen('php://output', 'w');
        fputcsv($out, ['Orden', 'Fecha de creación', 'Fecha programada', 'Estado actual', 'Cliente', 'Correo cliente', 'Teléfono cliente', 'Ciudad', 'Dirección', 'Servicio', 'Tipo', 'Problema', 'Especificaciones', 'Urgencia', 'Técnico', 'Correo técnico', 'Costo estimado COP', 'Método de pago', 'Fecha cambio', 'Acción', 'Estado anterior', 'Estado nuevo', 'Actor', 'Rol actor', 'Detalle de auditoría']);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $row = filaSolicitudAdmin($row);
            fputcsv($out, array_map('csvSolicitudCell', [
                $row['id'], $row['fecha'], $row['fecha_programada'], $row['estado'],
                $row['cliente_nombre'], $row['cliente_email'], $row['cliente_telefono'],
                $row['cliente_ciudad'], $row['direccion'], $row['especialidad'],
                $row['modalidad'], $row['problema'], $row['especificaciones'],
                $row['urgencia'], $row['tecnico_nombre'], $row['tecnico_email'],
                $row['costo'], $row['metodo_pago'], $row['auditoria_fecha'],
                $row['auditoria_accion'], $row['auditoria_anterior'], $row['auditoria_nuevo'],
                $row['auditoria_actor'], $row['auditoria_rol'], $row['auditoria_detalle']
            ]));
        }
        fclose($out);
        exit;
    }

    if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        asegurarTablaHistorialSolicitudes($pdo);
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) $input = $_POST;

        $id = (int)($input['id_solicitud'] ?? 0);
        $newStatus = trim((string)($input['estado'] ?? ''));
        $note = trim((string)($input['observacion'] ?? ''));
        $allowed = ['Pendiente', 'Cotizado', 'Aceptado', 'En Camino', 'En Domicilio', 'EnProceso', 'Completado', 'Cancelado'];
        if ($id < 1 || !in_array($newStatus, $allowed, true) || mb_strlen($note) > 500) {
            responderJson(['ok' => false, 'mensaje' => 'Estado, solicitud u observación no válidos.'], 400);
        }

        $pdo->beginTransaction();
        $find = $pdo->prepare('SELECT Estado FROM SolicitudesServicio WHERE Id = ? FOR UPDATE');
        $find->execute([$id]);
        $oldStatus = $find->fetchColumn();
        if ($oldStatus === false) {
            $pdo->rollBack();
            responderJson(['ok' => false, 'mensaje' => 'La solicitud no existe.'], 404);
        }
        if ($oldStatus !== $newStatus) {
            $update = $pdo->prepare('UPDATE SolicitudesServicio SET Estado = ? WHERE Id = ?');
            $update->execute([$newStatus, $id]);
            $log = $pdo->prepare(
                'INSERT INTO HistorialSolicitudes
                    (SolicitudServicioId, UsuarioId, RolUsuario, Accion, EstadoAnterior, EstadoNuevo, Detalle)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $log->execute([
                $id,
                (int)$admin['id'],
                'admin',
                $newStatus === 'Cancelado' ? 'Cancelación administrativa' : 'Cambio de estado administrativo',
                $oldStatus,
                $newStatus,
                $note !== '' ? $note : null
            ]);
        }
        $pdo->commit();
        responderJson([
            'ok' => true,
            'id_solicitud' => $id,
            'estado_anterior' => $oldStatus,
            'estado' => $newStatus,
            'mensaje' => $oldStatus === $newStatus ? 'La solicitud ya tenía ese estado.' : 'Estado actualizado y cambio registrado en auditoría.'
        ]);
    }

    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('AdminSolicitudesController: ' . $e->getMessage());
    responderJson(['ok' => false, 'mensaje' => 'No se pudo completar la operación de solicitudes.'], 500);
}
