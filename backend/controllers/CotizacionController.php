<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';
$uSesion = exigirRol(['cliente']);
$idUsuario = (int)$uSesion['id'];
$pdo = obtenerConexion();

if ($action === 'usuarioActual' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $st = $pdo->prepare('SELECT Id AS id, NombreCompleto AS nombre, CorreoElectronico AS email, Direccion AS direccion FROM Usuarios WHERE Id = ? LIMIT 1');
        $st->execute([$idUsuario]);
        $usuario = $st->fetch();

        if (!$usuario) {
            responderJson(['ok' => false, 'mensaje' => 'Usuario no encontrado en la base de datos.'], 404);
        }

        $stNotif = $pdo->prepare('SELECT COUNT(*) FROM Notificaciones WHERE UsuarioId = ? AND Leido = 0');
        $stNotif->execute([$idUsuario]);
        $usuario['notificaciones_no_leidas'] = (int)$stNotif->fetchColumn();

        responderJson([
            'ok'      => true,
            'usuario' => $usuario,
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al consultar los datos del usuario.'], 500);
    }
}

if ($action === 'crear' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $idTecnico        = isset($input['id_tecnico']) ? (int)$input['id_tecnico'] : 0;
    $especialidad     = trim((string)($input['especialidad'] ?? ''));
    $urgencia         = trim((string)($input['urgencia'] ?? 'Normal'));
    $modalidadRaw     = strtolower(trim((string)($input['modalidad'] ?? 'Domicilio')));
    $tipoServicio     = strpos($modalidadRaw, 'local') !== false ? 'Local' : 'Domicilio';
    $metodoPago       = trim((string)($input['metodo_pago'] ?? ''));
    $descripcionFalla = trim((string)($input['descripcion_falla'] ?? ''));
    $especificaciones = trim((string)($input['especificaciones_tecnicas'] ?? ''));
    $direccion        = trim((string)($input['direccion'] ?? ''));
    $fechaHora        = trim((string)($input['fecha_hora'] ?? ''));

    $nivelesValidos = ['Baja', 'Normal', 'Alta', 'Urgente'];
    $nivelUrgencia = in_array($urgencia, $nivelesValidos, true) ? $urgencia : 'Normal';

    if ($idTecnico <= 0 || $descripcionFalla === '' || $direccion === '') {
        responderJson(['ok' => false, 'mensaje' => 'Completa todos los campos obligatorios para enviar la cotización.'], 400);
    }

    $fechaHoraFormateada = null;
    if ($fechaHora !== '') {
        $timestamp = strtotime($fechaHora);
        if ($timestamp !== false) {
            $fechaHoraFormateada = date('Y-m-d H:i:s', $timestamp);
        }
    }

    try {
        $stCli = $pdo->prepare('SELECT Id FROM Clientes WHERE UsuarioId = ? LIMIT 1');
        $stCli->execute([$idUsuario]);
        $clienteId = (int)$stCli->fetchColumn();
        if ($clienteId < 1) {
            responderJson(['ok' => false, 'mensaje' => 'No se encontró perfil de cliente para tu cuenta.'], 404);
        }

        $stTec = $pdo->prepare('SELECT CategoriaId FROM Tecnicos WHERE Id = ? LIMIT 1');
        $stTec->execute([$idTecnico]);
        $categoriaId = (int)$stTec->fetchColumn();
        if ($categoriaId < 1 && $especialidad !== '') {
            $stCat = $pdo->prepare('SELECT Id FROM Categorias WHERE LOWER(Nombre) = LOWER(?) LIMIT 1');
            $stCat->execute([$especialidad]);
            $categoriaId = (int)$stCat->fetchColumn();
        }
        if ($categoriaId < 1) {
            $categoriaId = (int)$pdo->query('SELECT Id FROM Categorias ORDER BY Id ASC LIMIT 1')->fetchColumn();
        }

        $stIns = $pdo->prepare(
            "INSERT INTO SolicitudesServicio
             (ClienteId, TecnicoId, CategoriaId, DescripcionProblema, Especificaciones, TipoServicio, Direccion, FechaProgramada, NivelUrgencia, MetodoPago, CostoEstimado, Estado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'Pendiente')"
        );
        $stIns->execute([
            $clienteId,
            $idTecnico,
            $categoriaId,
            $descripcionFalla,
            $especificaciones !== '' ? $especificaciones : null,
            $tipoServicio,
            $direccion,
            $fechaHoraFormateada,
            $nivelUrgencia,
            $metodoPago !== '' ? $metodoPago : null,
        ]);

        responderJson([
            'ok'           => true,
            'id_solicitud' => (int)$pdo->lastInsertId(),
            'mensaje'      => 'Solicitud de cotización registrada correctamente.',
        ]);
    } catch (Throwable $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al guardar la solicitud en la base de datos.'], 500);
    }
}

responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
