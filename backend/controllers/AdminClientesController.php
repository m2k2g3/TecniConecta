<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$admin = exigirRol(['admin']);
$action = $_GET['action'] ?? 'listar';

function clienteWhere(array &$params): string {
    $where = ["u.Rol = 'Cliente'"];
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q !== '') {
        $columns = ['u.NombreCompleto', 'u.CorreoElectronico', 'u.Telefono', 'u.Ciudad', 'u.Direccion', 'CAST(c.Id AS CHAR)'];
        $search = [];
        foreach ($columns as $index => $column) {
            $key = ':q' . $index;
            $search[] = $column . ' LIKE ' . $key;
            $params[$key] = '%' . $q . '%';
        }
        $where[] = '(' . implode(' OR ', $search) . ')';
    }

    foreach (['nombre' => 'u.NombreCompleto', 'email' => 'u.CorreoElectronico', 'ciudad' => 'u.Ciudad'] as $key => $column) {
        $value = trim((string)($_GET[$key] ?? ''));
        if ($value !== '') {
            $param = ':' . $key;
            $where[] = $column . ' LIKE ' . $param;
            $params[$param] = '%' . $value . '%';
        }
    }

    return implode(' AND ', $where);
}

function clienteQuery(PDO $pdo, string $where, array $params, ?int $limit = null, int $offset = 0): array {
    $limiteSql = $limit !== null ? ' LIMIT ' . max(1, $limit) . ' OFFSET ' . max(0, $offset) : '';
    $stmt = $pdo->prepare(
        "SELECT u.Id AS usuario_id, c.Id AS cliente_id, u.NombreCompleto AS nombre,
                u.CorreoElectronico AS email, u.Telefono AS telefono, u.Direccion AS direccion,
                u.Ciudad AS ciudad, u.EstaActivo AS activo, u.FechaCreacion AS fecha_registro,
                (SELECT COUNT(*) FROM SolicitudesServicio s WHERE s.ClienteId = c.Id) AS solicitudes,
                (SELECT COUNT(*) FROM Usuarios ue
                   INNER JOIN Clientes ce ON ce.UsuarioId = ue.Id
                   WHERE ue.Rol = 'Cliente' AND LOWER(TRIM(ue.CorreoElectronico)) = LOWER(TRIM(u.CorreoElectronico))) AS coincidencias_email,
                (SELECT COUNT(*) FROM Usuarios ut
                   INNER JOIN Clientes ct ON ct.UsuarioId = ut.Id
                   WHERE ut.Rol = 'Cliente' AND ut.Telefono IS NOT NULL AND TRIM(ut.Telefono) <> ''
                     AND REGEXP_REPLACE(ut.Telefono, '[^0-9]', '') = REGEXP_REPLACE(u.Telefono, '[^0-9]', '')) AS coincidencias_telefono
         FROM Usuarios u
         INNER JOIN Clientes c ON c.UsuarioId = u.Id
         WHERE {$where}
         ORDER BY u.FechaCreacion DESC, u.Id DESC{$limiteSql}"
    );
    $stmt->execute($params);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function formatearCliente(array $row): array {
    $email = trim((string)($row['email'] ?? ''));
    $telefono = (string)($row['telefono'] ?? '');
    $soloDigitos = preg_replace('/\D+/', '', $telefono);
    $problemas = [];

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $problemas[] = 'Correo inválido o ausente';
    if (strlen($soloDigitos) < 7 || strlen($soloDigitos) > 10) $problemas[] = 'Teléfono inválido o ausente';
    if ((int)($row['coincidencias_email'] ?? 0) > 1) $problemas[] = 'Correo duplicado';
    if ((int)($row['coincidencias_telefono'] ?? 0) > 1) $problemas[] = 'Teléfono duplicado';

    return [
        'id' => (int)$row['cliente_id'],
        'usuario_id' => (int)$row['usuario_id'],
        'nombre' => (string)$row['nombre'],
        'email' => $email,
        'telefono' => $telefono,
        'direccion' => (string)($row['direccion'] ?? ''),
        'ciudad' => (string)($row['ciudad'] ?? ''),
        'fecha_registro' => (string)($row['fecha_registro'] ?? ''),
        'solicitudes' => (int)($row['solicitudes'] ?? 0),
        'activo' => (int)$row['activo'] === 1,
        'problemas_contacto' => $problemas,
    ];
}

function csvCell($value): string {
    $value = (string)($value ?? '');
    return preg_match('/^[\s]*[=+\-@]/u', $value) ? "'" . $value : $value;
}

try {
    $pdo = obtenerConexion();

    if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $params = [];
        $where = clienteWhere($params);
        $totalStmt = $pdo->prepare("SELECT COUNT(*) FROM Usuarios u INNER JOIN Clientes c ON c.UsuarioId = u.Id WHERE {$where}");
        $totalStmt->execute($params);
        $totalFiltrado = (int)$totalStmt->fetchColumn();

        $pagina = max(1, (int)($_GET['page'] ?? 1));
        $porPagina = min(100, max(5, (int)($_GET['per_page'] ?? 10)));
        $paginas = max(1, (int)ceil($totalFiltrado / $porPagina));
        $pagina = min($pagina, $paginas);
        $offset = ($pagina - 1) * $porPagina;

        $rows = clienteQuery($pdo, $where, $params, $porPagina, $offset);
        $clientes = array_map('formatearCliente', $rows);
        $totalGlobal = (int)$pdo->query("SELECT COUNT(*) FROM Clientes c INNER JOIN Usuarios u ON u.Id = c.UsuarioId WHERE u.Rol = 'Cliente'")->fetchColumn();

        responderJson([
            'ok' => true,
            'admin' => ['nombre' => $admin['nombre']],
            'clientes' => $clientes,
            'paginacion' => ['pagina' => $pagina, 'por_pagina' => $porPagina, 'total_filtrado' => $totalFiltrado, 'total_global' => $totalGlobal, 'paginas' => $paginas]
        ]);
    }

    if ($action === 'detalle' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $clienteId = (int)($_GET['id'] ?? 0);
        if ($clienteId < 1) responderJson(['ok' => false, 'mensaje' => 'Cliente inválido.'], 400);

        $stmt = $pdo->prepare(
            "SELECT u.Id AS usuario_id, c.Id AS cliente_id, u.NombreCompleto AS nombre,
                    u.CorreoElectronico AS email, u.Telefono AS telefono, u.Direccion AS direccion,
                    u.Ciudad AS ciudad, u.EstaActivo AS activo, u.FechaCreacion AS fecha_registro,
                    (SELECT COUNT(*) FROM SolicitudesServicio s WHERE s.ClienteId = c.Id) AS solicitudes,
                    (SELECT COUNT(*) FROM Usuarios ue INNER JOIN Clientes ce ON ce.UsuarioId = ue.Id
                     WHERE ue.Rol = 'Cliente' AND LOWER(TRIM(ue.CorreoElectronico)) = LOWER(TRIM(u.CorreoElectronico))) AS coincidencias_email,
                    (SELECT COUNT(*) FROM Usuarios ut INNER JOIN Clientes ct ON ct.UsuarioId = ut.Id
                     WHERE ut.Rol = 'Cliente' AND ut.Telefono IS NOT NULL AND TRIM(ut.Telefono) <> ''
                     AND REGEXP_REPLACE(ut.Telefono, '[^0-9]', '') = REGEXP_REPLACE(u.Telefono, '[^0-9]', '')) AS coincidencias_telefono
             FROM Clientes c INNER JOIN Usuarios u ON u.Id = c.UsuarioId
             WHERE c.Id = ? AND u.Rol = 'Cliente' LIMIT 1"
        );
        $stmt->execute([$clienteId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) responderJson(['ok' => false, 'mensaje' => 'Cliente no encontrado.'], 404);

        $stmtSolicitudes = $pdo->prepare(
            'SELECT s.Id AS id, s.DescripcionProblema AS problema, s.Estado AS estado,
                    s.CostoEstimado AS costo, s.MetodoPago AS metodo_pago, s.TipoServicio AS tipo_servicio,
                    s.Direccion AS direccion, s.FechaCreacion AS fecha, c.Nombre AS categoria,
                    u.NombreCompleto AS tecnico
             FROM SolicitudesServicio s
             INNER JOIN Categorias c ON c.Id = s.CategoriaId
             LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
             LEFT JOIN Usuarios u ON u.Id = t.UsuarioId
             WHERE s.ClienteId = ? ORDER BY s.FechaCreacion DESC, s.Id DESC'
        );
        $stmtSolicitudes->execute([$clienteId]);

        responderJson([
            'ok' => true,
            'cliente' => formatearCliente($row),
            'solicitudes' => $stmtSolicitudes->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    if ($action === 'exportar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $params = [];
        $where = clienteWhere($params);
        $stmt = $pdo->prepare(
            "SELECT u.Id AS usuario_id, c.Id AS cliente_id, u.NombreCompleto AS nombre,
                    u.CorreoElectronico AS email, u.Telefono AS telefono, u.Direccion AS direccion,
                    u.Ciudad AS ciudad, u.EstaActivo AS activo, u.FechaCreacion AS fecha_registro,
                    (SELECT COUNT(*) FROM SolicitudesServicio sx WHERE sx.ClienteId = c.Id) AS solicitudes,
                    (SELECT COUNT(*) FROM Usuarios ue INNER JOIN Clientes ce ON ce.UsuarioId = ue.Id
                     WHERE ue.Rol = 'Cliente' AND LOWER(TRIM(ue.CorreoElectronico)) = LOWER(TRIM(u.CorreoElectronico))) AS coincidencias_email,
                    (SELECT COUNT(*) FROM Usuarios ut INNER JOIN Clientes ct ON ct.UsuarioId = ut.Id
                     WHERE ut.Rol = 'Cliente' AND ut.Telefono IS NOT NULL AND TRIM(ut.Telefono) <> ''
                     AND REGEXP_REPLACE(ut.Telefono, '[^0-9]', '') = REGEXP_REPLACE(u.Telefono, '[^0-9]', '')) AS coincidencias_telefono,
                    s.Id AS solicitud_id, cat.Nombre AS categoria, s.DescripcionProblema AS problema,
                    s.Estado AS estado_solicitud, s.CostoEstimado AS costo_estimado,
                    s.FechaCreacion AS fecha_solicitud
             FROM Usuarios u
             INNER JOIN Clientes c ON c.UsuarioId = u.Id
             LEFT JOIN SolicitudesServicio s ON s.ClienteId = c.Id
             LEFT JOIN Categorias cat ON cat.Id = s.CategoriaId
             WHERE {$where}
             ORDER BY u.FechaCreacion DESC, u.Id DESC, s.FechaCreacion DESC, s.Id DESC"
        );
        $stmt->execute($params);
        header_remove('Content-Type');
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="clientes-y-solicitudes-' . date('Y-m-d') . '.csv"');
        echo "\xEF\xBB\xBF";
        $out = fopen('php://output', 'w');
        fputcsv($out, ['Cliente ID', 'Nombre', 'Correo', 'Teléfono', 'Ciudad', 'Dirección', 'Fecha de registro', 'Estado de cuenta', 'Solicitudes', 'Observaciones de contacto', 'Solicitud ID', 'Categoría', 'Problema', 'Estado solicitud', 'Costo estimado', 'Fecha solicitud']);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $client = formatearCliente($row);
            $base = [$client['id'], $client['nombre'], $client['email'], $client['telefono'], $client['ciudad'], $client['direccion'], $client['fecha_registro'], $client['activo'] ? 'Activo' : 'Inactivo', $client['solicitudes'], implode('; ', $client['problemas_contacto'])];
            if ($row['solicitud_id'] === null) {
                fputcsv($out, array_map('csvCell', array_merge($base, ['', '', '', '', '', ''])));
                continue;
            }
            fputcsv($out, array_map('csvCell', array_merge($base, [
                $row['solicitud_id'], $row['categoria'], $row['problema'], $row['estado_solicitud'],
                $row['costo_estimado'], $row['fecha_solicitud']
            ])));
        }
        fclose($out);
        exit;
    }

    if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) $input = $_POST;

        $usuarioId = (int)($input['usuario_id'] ?? 0);
        $activo = (int)($input['activo'] ?? -1);
        if ($usuarioId <= 0 || !in_array($activo, [0, 1], true)) {
            responderJson(['ok' => false, 'mensaje' => 'Datos inválidos para actualizar el cliente.'], 400);
        }

        $stmt = $pdo->prepare("UPDATE Usuarios SET EstaActivo = ? WHERE Id = ? AND Rol = 'Cliente'");
        $stmt->execute([$activo, $usuarioId]);
        if ($stmt->rowCount() < 1) {
            $check = $pdo->prepare("SELECT Id FROM Usuarios WHERE Id = ? AND Rol = 'Cliente' LIMIT 1");
            $check->execute([$usuarioId]);
            if (!$check->fetchColumn()) responderJson(['ok' => false, 'mensaje' => 'Cliente no encontrado.'], 404);
        }
        responderJson(['ok' => true, 'usuario_id' => $usuarioId, 'activo' => $activo, 'mensaje' => $activo === 1 ? 'Cliente habilitado correctamente.' : 'Cliente suspendido correctamente.']);
    }

    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
} catch (Throwable $e) {
    error_log('AdminClientesController: ' . $e->getMessage());
    responderJson(['ok' => false, 'mensaje' => 'Error al consultar los clientes.'], 500);
}
