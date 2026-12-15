<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../models/Usuario.php';
require_once __DIR__ . '/../../config/conexion.php';

switch ($_GET['accion'] ?? '') {
    case 'login':             login();            break;
    case 'logout':            logout();           break;
    case 'sesion':            sesion();           break;
    case 'registro-cliente':  registrarCliente(); break;
    case 'perfil':            perfil();           break;
    case 'actualizar-perfil': actualizarPerfil(); break;
    case 'actualizar-foto':   actualizarFoto();   break;
    case 'cambiar-correo':    cambiarCorreo();    break;
    case 'cambiar-password':  cambiarPassword();  break;
    case 'eliminar-cuenta':   eliminarCuenta();   break;
    default: responderJson(['ok' => false, 'mensaje' => 'Acción no válida'], 400);
}

function login(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $datos    = json_decode(file_get_contents('php://input'), true) ?? [];
    $email    = strtolower(trim((string)($datos['email'] ?? '')));
    $password = (string)($datos['password'] ?? '');

    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
        responderJson(['ok' => false, 'mensaje' => 'Escribe un correo y una contraseña válidos'], 422);
    }

    $u = Usuario::buscarPorEmail($email);
    if (!$u || !password_verify($password, $u['ContrasenaHash'])) {
        responderJson(['ok' => false, 'mensaje' => 'Correo o contraseña incorrectos'], 401);
    }

    $rol = strtolower($u['Rol']);
    if (!isset(RUTAS_POR_ROL[$rol])) {
        responderJson(['ok' => false, 'mensaje' => 'Tu cuenta no tiene un rol válido'], 403);
    }
    if ((int)$u['EstaActivo'] !== 1) {
        responderJson(['ok' => false, 'mensaje' => 'Tu cuenta está desactivada. Contacta al administrador'], 403);
    }
    if ($rol === 'tecnico' && $u['EstadoVerificacion'] !== 'Verificado') {
        $mensaje = $u['EstadoVerificacion'] === 'Rechazado'
            ? 'Tu solicitud fue rechazada. Contacta al administrador'
            : 'Tu cuenta está en revisión. El administrador debe validar tus documentos';
        responderJson(['ok' => false, 'mensaje' => $mensaje], 403);
    }

    iniciarSesionSegura();
    session_regenerate_id(true);
    $_SESSION['usuario'] = [
        'id'     => (int)$u['Id'],
        'nombre' => $u['NombreCompleto'],
        'email'  => $u['CorreoElectronico'],
        'rol'    => $rol,
    ];

    responderJson([
        'ok'       => true,
        'usuario'  => ['nombre' => $u['NombreCompleto'], 'rol' => $rol],
        'redirect' => RUTAS_POR_ROL[$rol],
    ]);
}

function registrarCliente(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $datos     = json_decode(file_get_contents('php://input'), true) ?? [];
    $nombre    = trim((string)($datos['nombre'] ?? ''));
    $email     = strtolower(trim((string)($datos['correo'] ?? $datos['email'] ?? '')));
    $telefono  = trim((string)($datos['telefono'] ?? ''));
    $ciudad    = trim((string)($datos['ciudad'] ?? ''));
    $direccion = trim((string)($datos['direccion'] ?? ''));
    $password  = (string)($datos['password'] ?? '');

    if ($nombre === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        responderJson(['ok' => false, 'mensaje' => 'Por favor completa todos los campos requeridos con datos válidos'], 422);
    }

    try {
        $conexion = obtenerConexion();

        $st = $conexion->prepare('SELECT Id FROM Usuarios WHERE LOWER(TRIM(CorreoElectronico)) = ? LIMIT 1');
        $st->execute([$email]);
        if ($st->fetch()) {
            responderJson(['ok' => false, 'mensaje' => 'Este correo electrónico ya se encuentra registrado'], 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);

        $conexion->beginTransaction();

        $stUser = $conexion->prepare('INSERT INTO Usuarios (NombreCompleto, CorreoElectronico, ContrasenaHash, Rol, Telefono, Direccion, Ciudad, EstaActivo) VALUES (?, ?, ?, "Cliente", ?, ?, ?, 1)');
        $stUser->execute([$nombre, $email, $hash, $telefono, $direccion, $ciudad]);
        $usuarioId = (int)$conexion->lastInsertId();

        $stCliente = $conexion->prepare('INSERT INTO Clientes (UsuarioId, Rol) VALUES (?, "Cliente")');
        $stCliente->execute([$usuarioId]);

        $conexion->commit();

        iniciarSesionSegura();
        session_regenerate_id(true);
        $_SESSION['usuario'] = [
            'id'     => $usuarioId,
            'nombre' => $nombre,
            'email'  => $email,
            'rol'    => 'cliente'
        ];

        responderJson([
            'ok'       => true,
            'mensaje'  => '¡Registro exitoso! Redirigiendo a tu perfil...',
            'redirect' => RUTAS_POR_ROL['cliente'],
            'usuario'  => $_SESSION['usuario']
        ]);
    } catch (Exception $e) {
        if (isset($conexion) && $conexion->inTransaction()) {
            $conexion->rollBack();
        }
        responderJson(['ok' => false, 'mensaje' => 'Error al registrar usuario: ' . $e->getMessage()], 500);
    }
}

function logout(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }

    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!validarSolicitudLogout($token !== '' ? $token : null)) {
        responderJson(['ok' => false, 'mensaje' => 'Solicitud de cierre de sesión inválida'], 403);
    }

    cerrarSesionActual();
    responderJson(['ok' => true, 'mensaje' => 'Sesión cerrada correctamente']);
}

function sesion(): void {
    $u = usuarioActual();
    if (!$u) {
        responderJson(['ok' => false]);
    }
    responderJson([
        'ok' => true,
        'usuario' => $u,
        'redirect' => RUTAS_POR_ROL[$u['rol']],
        'csrf_token' => generarTokenCsrf(),
    ]);
}

function formatearPerfilUsuario(array $u): array {
    return [
        'id'         => (int)$u['Id'],
        'nombre'     => $u['NombreCompleto'] ?? '',
        'correo'     => $u['CorreoElectronico'] ?? '',
        'rol'        => strtolower((string)($u['Rol'] ?? '')),
        'telefono'   => $u['Telefono'] ?? '',
        'ciudad'     => $u['Ciudad'] ?? '',
        'direccion'  => $u['Direccion'] ?? '',
        'fotoPerfil' => $u['UrlFotoPerfil'] ?? '',
    ];
}

function perfil(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }

    $u = Usuario::buscarPorId((int)$uSesion['id']);
    if (!$u || (int)$u['EstaActivo'] !== 1) {
        cerrarSesionActual();
        responderJson(['ok' => false, 'mensaje' => 'Tu cuenta no está activa o no existe'], 401);
    }

    responderJson([
        'ok'      => true,
        'usuario' => formatearPerfilUsuario($u),
    ]);
}

function actualizarPerfil(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }

    $datos     = json_decode(file_get_contents('php://input'), true) ?? [];
    $nombre    = trim((string)($datos['nombre'] ?? ''));
    $telefono  = trim((string)($datos['telefono'] ?? ''));
    $ciudad    = trim((string)($datos['ciudad'] ?? ''));
    $direccion = trim((string)($datos['direccion'] ?? ''));

    if ($nombre === '' || $telefono === '' || $ciudad === '' || $direccion === '') {
        responderJson(['ok' => false, 'mensaje' => 'Todos los campos marcados con asterisco (*) son obligatorios.'], 422);
    }
    if (!preg_match('/^[0-9]{7,10}$/', $telefono)) {
        responderJson(['ok' => false, 'mensaje' => 'El número de teléfono debe contener entre 7 y 10 dígitos numéricos.'], 422);
    }

    try {
        Usuario::actualizarPerfil((int)$uSesion['id'], $nombre, $telefono, $ciudad, $direccion);
        $_SESSION['usuario']['nombre'] = $nombre;
        $actualizado = Usuario::buscarPorId((int)$uSesion['id']);
        responderJson([
            'ok'      => true,
            'mensaje' => '¡Tus datos personales han sido actualizados exitosamente!',
            'usuario' => $actualizado ? formatearPerfilUsuario($actualizado) : null,
        ]);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al actualizar los datos personales.'], 500);
    }
}

function actualizarFoto(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }

    if (!isset($_FILES['foto']) || $_FILES['foto']['error'] !== UPLOAD_ERR_OK) {
        responderJson(['ok' => false, 'mensaje' => 'No se recibió una imagen válida.'], 422);
    }

    $archivo = $_FILES['foto'];
    if ($archivo['size'] > 3 * 1024 * 1024) {
        responderJson(['ok' => false, 'mensaje' => 'La imagen supera el límite de 3MB. Por favor selecciona una imagen más ligera.'], 422);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($archivo['tmp_name']);
    $extensiones = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];
    if (!isset($extensiones[$mime])) {
        responderJson(['ok' => false, 'mensaje' => 'Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP.'], 422);
    }

    $carpeta = __DIR__ . '/../../uploads/avatars/';
    if (!is_dir($carpeta) && !mkdir($carpeta, 0755, true) && !is_dir($carpeta)) {
        responderJson(['ok' => false, 'mensaje' => 'No se pudo preparar la carpeta de imágenes.'], 500);
    }

    $nombreArchivo = 'avatar_' . (int)$uSesion['id'] . '_' . bin2hex(random_bytes(6)) . '.' . $extensiones[$mime];
    $rutaDestino = $carpeta . $nombreArchivo;
    if (!move_uploaded_file($archivo['tmp_name'], $rutaDestino)) {
        responderJson(['ok' => false, 'mensaje' => 'No se pudo guardar la fotografía en el servidor.'], 500);
    }

    $rutaRelativa = 'uploads/avatars/' . $nombreArchivo;
    try {
        $actual = Usuario::buscarPorId((int)$uSesion['id']);
        $fotoAnterior = $actual['UrlFotoPerfil'] ?? '';

        Usuario::actualizarFotoPerfil((int)$uSesion['id'], $rutaRelativa);

        if ($fotoAnterior !== '' && strpos($fotoAnterior, 'uploads/avatars/') === 0) {
            $rutaAnterior = __DIR__ . '/../../' . $fotoAnterior;
            if (is_file($rutaAnterior)) {
                @unlink($rutaAnterior);
            }
        }

        responderJson([
            'ok'         => true,
            'mensaje'    => '¡Fotografía de perfil actualizada con éxito!',
            'fotoPerfil' => $rutaRelativa,
        ]);
    } catch (Exception $e) {
        if (is_file($rutaDestino)) {
            @unlink($rutaDestino);
        }
        responderJson(['ok' => false, 'mensaje' => 'Error al guardar la fotografía en la base de datos.'], 500);
    }
}

function cambiarCorreo(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }

    $datos          = json_decode(file_get_contents('php://input'), true) ?? [];
    $nuevoCorreo    = strtolower(trim((string)($datos['nuevoCorreo'] ?? '')));
    $passwordActual = (string)($datos['passwordActual'] ?? '');

    if ($nuevoCorreo === '' || $passwordActual === '') {
        responderJson(['ok' => false, 'mensaje' => 'Por favor completa el nuevo correo y tu contraseña actual para confirmar.'], 422);
    }
    if (!filter_var($nuevoCorreo, FILTER_VALIDATE_EMAIL)) {
        responderJson(['ok' => false, 'mensaje' => 'El formato del nuevo correo electrónico no es válido.'], 422);
    }
    if ($nuevoCorreo === strtolower((string)$uSesion['email'])) {
        responderJson(['ok' => false, 'mensaje' => 'El nuevo correo no puede ser igual al correo que ya tienes registrado.'], 422);
    }

    $hashActual = Usuario::obtenerHashPorId((int)$uSesion['id']);
    if (!$hashActual || !password_verify($passwordActual, $hashActual)) {
        responderJson(['ok' => false, 'mensaje' => 'Contraseña incorrecta. Por seguridad, debes ingresar tu contraseña actual válida para autorizar el cambio de correo.'], 401);
    }

    try {
        if (Usuario::existeCorreoEnOtroUsuario($nuevoCorreo, (int)$uSesion['id'])) {
            responderJson(['ok' => false, 'mensaje' => 'El correo electrónico ingresado ya se encuentra registrado por otra cuenta.'], 409);
        }

        Usuario::actualizarCorreo((int)$uSesion['id'], $nuevoCorreo);
        $_SESSION['usuario']['email'] = $nuevoCorreo;
        session_regenerate_id(true);

        responderJson([
            'ok'          => true,
            'mensaje'     => "¡Correo electrónico actualizado con éxito a \"{$nuevoCorreo}\"! Tu sesión activa ha sido renovada.",
            'nuevoCorreo' => $nuevoCorreo,
        ]);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al actualizar el correo electrónico.'], 500);
    }
}

function cambiarPassword(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }

    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Inicia sesión para continuar'], 401);
    }

    $datos           = json_decode(file_get_contents('php://input'), true) ?? [];
    $passwordActual  = (string)($datos['passwordActual'] ?? '');
    $passwordNuevo   = (string)($datos['passwordNuevo'] ?? '');
    $passwordConfirm = (string)($datos['passwordConfirm'] ?? '');

    if ($passwordActual === '' || $passwordNuevo === '' || $passwordConfirm === '') {
        responderJson(['ok' => false, 'mensaje' => 'Por favor completa todos los campos de contraseña.'], 422);
    }

    if (strlen($passwordNuevo) < 6) {
        responderJson(['ok' => false, 'mensaje' => 'La nueva contraseña debe tener como mínimo 6 caracteres.'], 422);
    }

    if ($passwordNuevo !== $passwordConfirm) {
        responderJson(['ok' => false, 'mensaje' => 'La nueva contraseña y su confirmación no coinciden.'], 422);
    }

    if ($passwordNuevo === $passwordActual) {
        responderJson(['ok' => false, 'mensaje' => 'La nueva contraseña no puede ser idéntica a la anterior.'], 422);
    }

    try {
        $hashActual = Usuario::obtenerHashPorId((int)$uSesion['id']);
        if (!$hashActual || !password_verify($passwordActual, $hashActual)) {
            responderJson(['ok' => false, 'mensaje' => 'La contraseña actual ingresada es incorrecta.'], 401);
        }

        $nuevoHash = password_hash($passwordNuevo, PASSWORD_DEFAULT);
        Usuario::actualizarContrasena((int)$uSesion['id'], $nuevoHash);
        session_regenerate_id(true);

        responderJson(['ok' => true, 'mensaje' => '¡Contraseña cambiada exitosamente! Tu cuenta ahora está protegida con la nueva clave.']);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al actualizar la contraseña.'], 500);
    }
}

/**
 * Elimina permanentemente la cuenta del usuario autenticado (derecho al borrado de datos).
 * Exige sesión activa, confirmación textual ("ELIMINAR") y contraseña actual.
 */
function eliminarCuenta(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }

    $uSesion = usuarioActual();
    if (!$uSesion) {
        responderJson(['ok' => false, 'mensaje' => 'Debes iniciar sesión para eliminar tu cuenta'], 401);
    }

    $datos        = json_decode(file_get_contents('php://input'), true) ?? [];
    $password     = (string)($datos['password'] ?? '');
    $confirmacion = strtoupper(trim((string)($datos['confirmacion'] ?? '')));

    if ($confirmacion !== 'ELIMINAR') {
        responderJson(['ok' => false, 'mensaje' => 'Debes escribir ELIMINAR para confirmar la acción'], 422);
    }

    if ($password === '') {
        responderJson(['ok' => false, 'mensaje' => 'Ingresa tu contraseña actual para autorizar el borrado'], 422);
    }

    $hashActual = Usuario::obtenerHashPorId((int)$uSesion['id']);
    if (!$hashActual || !password_verify($password, $hashActual)) {
        responderJson(['ok' => false, 'mensaje' => 'La contraseña actual es incorrecta'], 401);
    }

    try {
        $eliminado = Usuario::eliminarPermanente((int)$uSesion['id']);
        if (!$eliminado) {
            responderJson(['ok' => false, 'mensaje' => 'No se pudo encontrar la cuenta para eliminar'], 404);
        }

        cerrarSesionActual();

        responderJson([
            'ok'       => true,
            'mensaje'  => 'Tu cuenta y todos tus datos personales han sido eliminados permanentemente.',
            'redirect' => '../login.html',
        ]);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al eliminar la cuenta: ' . $e->getMessage()], 500);
    }
}