<?php
/**
 * HU-89 · Auditoría y validación documental de técnicos (solo administrador).
 *
 * Acciones:
 *   GET  ?accion=listar              -> técnicos en estado 'Pendiente'
 *   GET  ?accion=documento&id=N      -> muestra el documento de soporte del técnico N
 *   POST ?accion=aprobar             -> { "id": N }
 *   POST ?accion=rechazar            -> { "id": N, "motivo": "..." }
 *
 * Estados de Tecnicos.EstadoVerificacion: 'Pendiente' | 'Verificado' | 'Rechazado'
 * (el login ya bloquea a cualquier técnico que no esté 'Verificado').
 */
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

switch ($_GET['accion'] ?? '') {
    case 'listar':    listarPendientes(); break;
    case 'documento': verDocumento();     break;
    case 'aprobar':   aprobar();          break;
    case 'rechazar':  rechazar();         break;
    default: responderJson(['ok' => false, 'mensaje' => 'Acción no válida'], 400);
}

function exigirMetodo(string $metodo): void {
    if ($_SERVER['REQUEST_METHOD'] !== $metodo) {
        responderJson(['ok' => false, 'mensaje' => 'Método no permitido'], 405);
    }
}

function leerJson(): array {
    return json_decode(file_get_contents('php://input'), true) ?? [];
}

function listarPendientes(): void {
    exigirMetodo('GET');
    exigirRol(['admin']);

    $sql = "SELECT t.Id, u.NombreCompleto, u.CorreoElectronico, u.Telefono, u.Ciudad,
                   t.AnosExperiencia, t.ServiciosOfrecidos,
                   (t.UrlDocumentoVerificacion IS NOT NULL AND t.UrlDocumentoVerificacion <> '') AS TieneDocumento
            FROM Tecnicos t
            JOIN Usuarios u ON u.Id = t.UsuarioId
            WHERE t.EstadoVerificacion = 'Pendiente'
            ORDER BY t.Id ASC";

    try {
        $filas = obtenerConexion()->query($sql)->fetchAll();
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'No se pudo consultar los técnicos pendientes'], 500);
    }

    $aspirantes = array_map(fn($f) => [
        'id'              => (int)$f['Id'],
        'nombre'          => $f['NombreCompleto'],
        'correo'          => $f['CorreoElectronico'],
        'telefono'        => $f['Telefono'] ?? '',
        'ciudad'          => $f['Ciudad'] ?? '',
        'anosExperiencia' => (int)$f['AnosExperiencia'],
        'servicios'       => $f['ServiciosOfrecidos'] ?? '',
        'tieneDocumento'  => (bool)$f['TieneDocumento'],
    ], $filas);

    responderJson(['ok' => true, 'aspirantes' => $aspirantes]);
}

/**
 * Entrega el documento por PHP (solo admin) en vez de enlazar directo a /uploads,
 * porque son documentos personales del técnico.
 * Supone que UrlDocumentoVerificacion guarda una ruta relativa a la raíz del
 * proyecto, por ejemplo "uploads/documentos/archivo.pdf".
 */
function verDocumento(): void {
    exigirMetodo('GET');
    exigirRol(['admin']);

    $id = (int)($_GET['id'] ?? 0);
    $st = obtenerConexion()->prepare('SELECT UrlDocumentoVerificacion FROM Tecnicos WHERE Id = ? LIMIT 1');
    $st->execute([$id]);
    $relativa = (string)($st->fetchColumn() ?: '');

    $raiz    = realpath(__DIR__ . '/../..');
    $uploads = realpath($raiz . '/uploads');
    $ruta    = $relativa !== '' ? realpath($raiz . '/' . ltrim($relativa, '/\\')) : false;

    // Solo se sirven archivos que estén dentro de /uploads
    if (!$ruta || !$uploads || strpos($ruta, $uploads . DIRECTORY_SEPARATOR) !== 0 || !is_file($ruta)) {
        responderJson(['ok' => false, 'mensaje' => 'El técnico no tiene un documento disponible'], 404);
    }

    $mime       = (new finfo(FILEINFO_MIME_TYPE))->file($ruta);
    $permitidos = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!in_array($mime, $permitidos, true)) {
        responderJson(['ok' => false, 'mensaje' => 'Formato de documento no permitido'], 415);
    }

    header('Content-Type: ' . $mime);
    header('Content-Disposition: inline');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Content-Length: ' . filesize($ruta));
    readfile($ruta);
    exit;
}

function aprobar(): void {
    exigirMetodo('POST');
    exigirRol(['admin']);

    $id = (int)(leerJson()['id'] ?? 0);
    if ($id < 1) {
        responderJson(['ok' => false, 'mensaje' => 'Técnico no válido'], 422);
    }

    try {
        $conexion = obtenerConexion();
        $st = $conexion->prepare('SELECT EstadoVerificacion, UrlDocumentoVerificacion FROM Tecnicos WHERE Id = ? LIMIT 1');
        $st->execute([$id]);
        $t = $st->fetch();

        if (!$t) {
            responderJson(['ok' => false, 'mensaje' => 'El técnico no existe'], 404);
        }
        if ($t['EstadoVerificacion'] !== 'Pendiente') {
            responderJson(['ok' => false, 'mensaje' => 'Este técnico ya fue revisado'], 409);
        }
        if (trim((string)$t['UrlDocumentoVerificacion']) === '') {
            responderJson(['ok' => false, 'mensaje' => 'No se puede aprobar: el técnico no adjuntó documento'], 422);
        }

        $up = $conexion->prepare("UPDATE Tecnicos SET EstadoVerificacion = 'Verificado', MotivoRechazo = NULL
                                  WHERE Id = ? AND EstadoVerificacion = 'Pendiente'");
        $up->execute([$id]);

        responderJson(['ok' => true, 'mensaje' => 'Técnico aprobado. Ya puede iniciar sesión.']);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al aprobar al técnico'], 500);
    }
}

function rechazar(): void {
    exigirMetodo('POST');
    exigirRol(['admin']);

    $datos  = leerJson();
    $id     = (int)($datos['id'] ?? 0);
    $motivo = trim((string)($datos['motivo'] ?? ''));

    if ($id < 1) {
        responderJson(['ok' => false, 'mensaje' => 'Técnico no válido'], 422);
    }
    if (mb_strlen($motivo) < 10) {
        responderJson(['ok' => false, 'mensaje' => 'Escribe el motivo del rechazo (mínimo 10 caracteres)'], 422);
    }
    if (mb_strlen($motivo) > 500) {
        responderJson(['ok' => false, 'mensaje' => 'El motivo no puede superar los 500 caracteres'], 422);
    }

    try {
        $conexion = obtenerConexion();
        $up = $conexion->prepare("UPDATE Tecnicos SET EstadoVerificacion = 'Rechazado', MotivoRechazo = ?
                                  WHERE Id = ? AND EstadoVerificacion = 'Pendiente'");
        $up->execute([$motivo, $id]);

        if ($up->rowCount() === 0) {
            responderJson(['ok' => false, 'mensaje' => 'El técnico no existe o ya fue revisado'], 409);
        }

        responderJson(['ok' => true, 'mensaje' => 'Técnico rechazado. El motivo quedó registrado.']);
    } catch (Exception $e) {
        responderJson(['ok' => false, 'mensaje' => 'Error al rechazar al técnico'], 500);
    }
}