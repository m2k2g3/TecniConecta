<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';
$admin = exigirRol(['admin']);

try {
    $pdo = obtenerConexion();

    if ($action === 'listar' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $sql = "SELECT t.Id AS id,
                       u.NombreCompleto AS nombre,
                       u.CorreoElectronico AS email,
                       u.UrlFotoPerfil AS avatar,
                       c.Nombre AS especialidad,
                       t.ServiciosOfrecidos AS descripcion_servicio,
                       t.AnosExperiencia AS experiencia,
                       t.PrecioBaseVisita AS tarifa_base,
                       t.TarifaPorHoraMax AS tarifa_max,
                       t.UrlDocumentoVerificacion AS documento_pdf,
                       t.EstadoVerificacion AS estado_verificacion,
                       u.EstaActivo AS activo,
                       COALESCE(e.CalificacionPromedio, 0) AS calificacion,
                       COUNT(CASE WHEN s.Estado = 'Completado' THEN 1 END) AS trabajos_realizados
                FROM Tecnicos t
                JOIN Usuarios u ON u.Id = t.UsuarioId
                JOIN Categorias c ON c.Id = t.CategoriaId
                LEFT JOIN vw_EstadisticasTecnico e ON e.TecnicoId = t.Id
                LEFT JOIN SolicitudesServicio s ON s.TecnicoId = t.Id
                GROUP BY t.Id, u.NombreCompleto, u.CorreoElectronico, u.UrlFotoPerfil,
                         c.Nombre, t.ServiciosOfrecidos, t.AnosExperiencia,
                         t.PrecioBaseVisita, t.TarifaPorHoraMax, t.UrlDocumentoVerificacion,
                         t.EstadoVerificacion, u.EstaActivo, e.CalificacionPromedio
                ORDER BY t.Id ASC";

        $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        $tecnicos = array_map(static function ($row) {
            $estado = 'Pendiente';
            if ((int)$row['activo'] === 0) {
                $estado = 'Suspendido';
            } elseif ($row['estado_verificacion'] === 'Verificado') {
                $estado = 'Aprobado';
            } elseif ($row['estado_verificacion'] === 'Rechazado') {
                $estado = 'Suspendido';
            }

            $documento = trim((string)($row['documento_pdf'] ?? ''));
            if ($documento !== '' && !preg_match('#^(?:https?:)?//#i', $documento)) {
                $documento = '../../' . ltrim(str_replace('\\', '/', $documento), '/');
            }

            return [
                'id' => (int)$row['id'],
                'nombre' => $row['nombre'],
                'email' => $row['email'],
                'avatar' => $row['avatar'] ?? '',
                'especialidad' => $row['especialidad'],
                'descripcion_servicio' => $row['descripcion_servicio'] ?? '',
                'experiencia' => ((int)$row['experiencia']) . ' años exp.',
                'calificacion' => number_format((float)$row['calificacion'], 1, '.', ''),
                'tarifa_base' => (float)$row['tarifa_base'],
                'tarifa_max' => $row['tarifa_max'] !== null ? (float)$row['tarifa_max'] : 0,
                'estado' => $estado,
                'activo' => (int)$row['activo'],
                'documento_pdf' => $documento,
                'trabajos_realizados' => (int)$row['trabajos_realizados']
            ];
        }, $rows);

        responderJson([
            'ok' => true,
            'admin' => ['nombre' => $admin['nombre']],
            'tecnicos' => $tecnicos
        ]);
    }

    if ($action === 'cambiarEstado' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) {
            $input = $_POST;
        }

        $idTecnico = (int)($input['id_tecnico'] ?? 0);
        $nuevoEstado = trim((string)($input['estado'] ?? ''));
        if ($idTecnico <= 0 || !in_array($nuevoEstado, ['Aprobado', 'Suspendido', 'Pendiente'], true)) {
            responderJson(['ok' => false, 'mensaje' => 'Datos inválidos para actualizar el estado del técnico.'], 400);
        }

        $stmt = $pdo->prepare('SELECT UsuarioId FROM Tecnicos WHERE Id = ? LIMIT 1');
        $stmt->execute([$idTecnico]);
        $tecnico = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$tecnico) {
            responderJson(['ok' => false, 'mensaje' => 'Técnico no encontrado.'], 404);
        }

        $pdo->beginTransaction();
        $estadoVerificacion = 'Verificado';
        $activo = 1;
        if ($nuevoEstado === 'Suspendido') {
            $activo = 0;
        } elseif ($nuevoEstado === 'Pendiente') {
            $estadoVerificacion = 'Pendiente';
        }

        $stmtTecnico = $pdo->prepare('UPDATE Tecnicos SET EstadoVerificacion = ? WHERE Id = ?');
        $stmtTecnico->execute([$estadoVerificacion, $idTecnico]);
        $stmtUsuario = $pdo->prepare('UPDATE Usuarios SET EstaActivo = ? WHERE Id = ?');
        $stmtUsuario->execute([$activo, (int)$tecnico['UsuarioId']]);
        $pdo->commit();

        responderJson([
            'ok' => true,
            'id_tecnico' => $idTecnico,
            'estado' => $nuevoEstado,
            'activo' => $activo,
            'mensaje' => "Estado del técnico actualizado a {$nuevoEstado}."
        ]);
    }

    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responderJson([
        'ok' => false,
        'mensaje' => 'Error al consultar el directorio de técnicos.'
    ], 500);
}