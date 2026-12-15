<?php
require_once __DIR__ . '/../backend/middleware/guard.php';

function verificar(bool $condicion, string $mensaje): void {
    if (!$condicion) {
        fwrite(STDERR, "Fallo: {$mensaje}\n");
        exit(1);
    }
}

session_id('tecni-conecta-logout-test');
session_start();
$_SESSION = [];

$_SESSION['usuario'] = ['id' => 1, 'rol' => 'cliente'];
$token = generarTokenCsrf();

verificar(validarSolicitudLogout($token), 'Debe aceptar el token válido con sesión activa');
verificar(!validarSolicitudLogout(null), 'Debe rechazar logout activo sin token');
verificar(!validarSolicitudLogout('token-invalido'), 'Debe rechazar token antiforgery inválido');

$_SESSION = [];
verificar(validarSolicitudLogout(null), 'Debe aceptar logout idempotente sin sesión');

session_destroy();
echo "Pruebas de logout: OK\n";
