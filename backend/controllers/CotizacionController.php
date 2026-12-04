<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

iniciarSesionSegura();

$action = $_GET['action'] ?? '';

function obtenerIdUsuarioSesion(): ?int {
    $u = usuarioActual();
    if ($u && !empty($u['id'])) {
        return (int)$u['id'];
    }
    $legacyId = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;
    return $legacyId ? (int)$legacyId : null;
}

function obtenerRolUsuarioSesion(array $usuarioDb): string {
    $u = usuarioActual();
    $rolDb = strtolower(trim((string)($usuarioDb['Rol'] ?? '')));
    if ($rolDb !== '') {
        return $rolDb;
    }
    return strtolower(trim((string)($u['rol'] ?? $_SESSION['rol'] ?? '')));
}

/**
 * 1. Obtener datos y rol del usuario autenticado desde la BD
 */
if ($action === 'usuarioActual' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $idUsuario = obtenerIdUsuarioSesion();

    if (!$idUsuario) {
        responderJson([
            'ok' => false,
            'mensaje' => 'No hay una sesión de usuario activa.'
        ], 401);
    }

    try {
        $conexion = obtenerConexion();
        $stmt = $conexion->prepare(
            'SELECT Id, NombreCompleto, CorreoElectronico, Rol, Direccion
             FROM Usuarios
             WHERE Id = ?
             LIMIT 1'
        );
        $stmt->execute([$idUsuario]);
        $usuario = $stmt->fetch();

        if (!$usuario) {
            responderJson([
                'ok' => false,
                'mensaje' => 'Usuario no encontrado en la base de datos.'
            ], 404);
        }

        $stmtNotif = $conexion->prepare(
            'SELECT COUNT(*) AS total FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0'
        );
        $stmtNotif->execute([$idUsuario]);
        $notifRow = $stmtNotif->fetch();
        $noLeidas = $notifRow ? (int)$notifRow['total'] : 0;

        $rol = obtenerRolUsuarioSesion($usuario);

        responderJson([
            'ok' => true,
            'usuario' => [
                'id'                       => (int)$usuario['Id'],
                'nombre'                   => $usuario['NombreCompleto'],
                'email'                    => $usuario['CorreoElectronico'],
                'direccion'                => $usuario['Direccion'] ?? '',
                'rol'                      => $rol,
                'es_tecnico'               => ($rol === 'tecnico'),
                'notificaciones_no_leidas' => $noLeidas
            ]
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al consultar los datos del usuario.'
        ], 500);
    }
}

/**
 * 2. Crear nueva solicitud de cotización vinculada al cliente en sesión
 */
if ($action === 'crear' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $idUsuario = obtenerIdUsuarioSesion();

    if (!$idUsuario) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Debes iniciar sesión para solicitar una cotización.'
        ], 401);
    }

    try {
        $conexion = obtenerConexion();

        // Validar rol real del usuario autenticado en BD y en sesión
        $stmtUser = $conexion->prepare('SELECT Id, Rol, EstaActivo FROM Usuarios WHERE Id = ? LIMIT 1');
        $stmtUser->execute([$idUsuario]);
        $usuarioDb = $stmtUser->fetch();

        if (!$usuarioDb || !(int)$usuarioDb['EstaActivo']) {
            responderJson([
                'ok' => false,
                'mensaje' => 'Tu cuenta no se encuentra activa.'
            ], 403);
        }

        $rol = obtenerRolUsuarioSesion($usuarioDb);
        if ($rol === 'tecnico') {
            responderJson([
                'ok' => false,
                'codigo' => 'COLEGA_NO_PERMITIDO',
                'mensaje' => 'No tienes permitido enviar solicitudes de cotización a otros técnicos porque tu cuenta está acreditada como Técnico (Colega).'
            ], 403);
        }

        // Verificar que el usuario cuente con un perfil de cliente
        $stmtCliente = $conexion->prepare('SELECT Id FROM Clientes WHERE UsuarioId = ? LIMIT 1');
        $stmtCliente->execute([$idUsuario]);
        $cliente = $stmtCliente->fetch();

        if (!$cliente) {
            responderJson([
                'ok' => false,
                'mensaje' => 'Solo los usuarios con rol de Cliente pueden enviar solicitudes de servicio.'
            ], 403);
        }
        $clienteId = (int)$cliente['Id'];

        $rawInput = file_get_contents('php://input');
        $input = json_decode($rawInput, true);
        if (!is_array($input)) {
            $input = $_POST;
        }

        $idTecnico        = isset($input['id_tecnico']) ? (int)$input['id_tecnico'] : 0;
        $especialidad     = trim((string)($input['especialidad'] ?? ''));
        $urgenciaRaw      = trim((string)($input['urgencia'] ?? ''));
        $modalidadRaw     = trim((string)($input['modalidad'] ?? ''));
        $metodoPago       = trim((string)($input['metodo_pago'] ?? ''));
        $descripcionFalla = trim((string)($input['descripcion_falla'] ?? ''));
        $especificaciones = trim((string)($input['especificaciones_tecnicas'] ?? ''));
        $direccion        = trim((string)($input['direccion'] ?? ''));
        $fechaHora        = trim((string)($input['fecha_hora'] ?? ''));

        if ($idTecnico <= 0 || $descripcionFalla === '' || $direccion === '') {
            responderJson([
                'ok' => false,
                'mensaje' => 'Completa todos los campos obligatorios para enviar la cotización.'
            ], 422);
        }

        // Confirmar que el técnico destino existe y está verificado
        $stmtTec = $conexion->prepare(
            'SELECT Id, CategoriaId FROM Tecnicos WHERE Id = ? AND EstadoVerificacion = "Verificado" LIMIT 1'
        );
        $stmtTec->execute([$idTecnico]);
        $tecnicoDb = $stmtTec->fetch();

        if (!$tecnicoDb) {
            responderJson([
                'ok' => false,
                'mensaje' => 'El técnico seleccionado no está disponible.'
            ], 404);
        }

        // Resolver CategoriaId (por nombre enviado o categoría principal del técnico)
        $categoriaId = (int)$tecnicoDb['CategoriaId'];
        if ($especialidad !== '') {
            $stmtCat = $conexion->prepare('SELECT Id FROM Categorias WHERE LOWER(Nombre) = LOWER(?) LIMIT 1');
            $stmtCat->execute([$especialidad]);
            $cat = $stmtCat->fetch();
            if ($cat) {
                $categoriaId = (int)$cat['Id'];
            }
        }

        // Mapear TipoServicio y NivelUrgencia a los valores permitidos por el esquema
        $tipoServicio = (stripos($modalidadRaw, 'taller') !== false || stripos($modalidadRaw, 'local') !== false)
            ? 'Local'
            : 'Domicilio';

        $nivelUrgencia = 'Normal';
        if (stripos($urgenciaRaw, 'emergencia') !== false || stripos($urgenciaRaw, 'urgente') !== false) {
            $nivelUrgencia = 'Urgente';
        } elseif (stripos($urgenciaRaw, 'prioritaria') !== false || stripos($urgenciaRaw, 'alta') !== false) {
            $nivelUrgencia = 'Alta';
        } elseif (stripos($urgenciaRaw, 'baja') !== false) {
            $nivelUrgencia = 'Baja';
        }

        $fechaProgramada = null;
        if ($fechaHora !== '') {
            $timestamp = strtotime($fechaHora);
            if ($timestamp !== false) {
                $fechaProgramada = date('Y-m-d H:i:s', $timestamp);
            }
        }

        $stmtInsert = $conexion->prepare(
            'INSERT INTO SolicitudesServicio (
                ClienteId, TecnicoId, CategoriaId, DescripcionProblema, Especificaciones,
                TipoServicio, Direccion, FechaProgramada, NivelUrgencia, MetodoPago,
                CostoEstimado, Estado
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "Pendiente")'
        );

        $stmtInsert->execute([
            $clienteId,
            $idTecnico,
            $categoriaId,
            $descripcionFalla,
            $especificaciones !== '' ? $especificaciones : null,
            $tipoServicio,
            $direccion,
            $fechaProgramada,
            $nivelUrgencia,
            $metodoPago !== '' ? $metodoPago : null,
            0
        ]);

        $idInsertado = (int)$conexion->lastInsertId();

        responderJson([
            'ok' => true,
            'id_solicitud' => $idInsertado,
            'mensaje' => 'Solicitud de cotización registrada correctamente.'
        ]);
    } catch (Throwable $e) {
        responderJson([
            'ok' => false,
            'mensaje' => 'Error al guardar la solicitud en la base de datos.'
        ], 500);
    }
}

responderJson([
    'ok' => false,
    'mensaje' => 'Acción no válida.'
], 404);
