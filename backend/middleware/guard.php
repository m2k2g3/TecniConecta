<?php
require_once __DIR__ . '/../../config/conexion.php';

const RUTAS_POR_ROL = [
    'admin'   => 'vistas/Admin/dashboard.html',
    'tecnico' => 'vistas/tecnico/panel_technician.html',
    'cliente' => 'vistas/cliente/dashboardCliente.html',
];

function iniciarSesionSegura(): void {
    if (session_status() === PHP_SESSION_NONE) {
        session_set_cookie_params(['path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
        session_start();
    }
}

function cerrarSesionActual(): void {
    if (session_status() === PHP_SESSION_NONE) {
        iniciarSesionSegura();
    }
    $_SESSION = [];
    if (!headers_sent()) {
        $c = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 3600,
            'path'     => $c['path'],
            'domain'   => $c['domain'],
            'secure'   => $c['secure'],
            'httponly' => $c['httponly'],
            'samesite' => 'Lax',
        ]);
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

function generarTokenCsrf(): string {
    iniciarSesionSegura();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return (string)$_SESSION['csrf_token'];
}

function validarSolicitudLogout(?string $token): bool {
    iniciarSesionSegura();
    if (empty($_SESSION['usuario'])) {
        return true;
    }

    $esperado = (string)($_SESSION['csrf_token'] ?? '');
    return $esperado !== '' && $token !== null && hash_equals($esperado, $token);
}

function responderJson(array $datos, int $codigo = 200): void {
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    header('Expires: 0');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

function usuarioActual(): ?array {
    iniciarSesionSegura();
    $usuario = $_SESSION['usuario'] ?? null;
    if (!$usuario) {
        return null;
    }

    $usuarioId = (int)($usuario['id'] ?? 0);
    if ($usuarioId < 1) {
        cerrarSesionActual();
        return null;
    }

    $sql = 'SELECT u.Id, u.NombreCompleto, u.CorreoElectronico, u.Rol, u.EstaActivo, t.EstadoVerificacion
            FROM Usuarios u
            LEFT JOIN Tecnicos t ON t.UsuarioId = u.Id
            WHERE u.Id = ?
            LIMIT 1';
    $st = obtenerConexion()->prepare($sql);
    $st->execute([$usuarioId]);
    $fila = $st->fetch();

    if (!$fila || (int)$fila['EstaActivo'] !== 1) {
        cerrarSesionActual();
        return null;
    }

    $rol = strtolower((string)$fila['Rol']);
    if ($rol === 'tecnico' && ($fila['EstadoVerificacion'] ?? '') !== 'Verificado') {
        cerrarSesionActual();
        return null;
    }

    $_SESSION['usuario'] = [
        'id'     => (int)$fila['Id'],
        'nombre' => $fila['NombreCompleto'],
        'email'  => $fila['CorreoElectronico'],
        'rol'    => $rol,
    ];

    return $_SESSION['usuario'];
}

function exigirRol(array $rolesPermitidos): array {
    $u = usuarioActual();
    if (!$u) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }
    if (!in_array($u['rol'], $rolesPermitidos, true)) {
        responderJson(['ok' => false, 'mensaje' => 'No tienes permiso para esto'], 403);
    }
    return $u;
}
