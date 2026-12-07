<?php
// backend/controllers/CotizacionTecnicoController.php
require_once __DIR__ . '/../../config/conexion.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

class CotizacionTecnicoController {
    private $conexion;

    public function __construct() {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
    }

    /**
     * Resuelve el Tecnico.Id real de la sesión o parámetro de prueba.
     */
    public function resolverTecnicoId(?int $solicitadoId = null): int {
        $usuarioSesionId = $_SESSION['usuario_id'] ?? null;
        $rolSesion = $_SESSION['rol'] ?? null;

        if ($usuarioSesionId && $rolSesion === 'Tecnico') {
            $sql = "SELECT Id FROM Tecnicos WHERE UsuarioId = :usuarioId LIMIT 1";
            $stmt = $this->conexion->prepare($sql);
            $stmt->execute([':usuarioId' => $usuarioSesionId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                return (int)$row['Id'];
            }
            throw new Exception("No se encontró el perfil de técnico para la sesión activa.");
        }

        $id = $solicitadoId ?? 1;
        $sqlCheck = "SELECT Id FROM Tecnicos WHERE Id = :id LIMIT 1";
        $stmtCheck = $this->conexion->prepare($sqlCheck);
        $stmtCheck->execute([':id' => $id]);
        $existe = $stmtCheck->fetch(PDO::FETCH_ASSOC);

        if (!$existe) {
            throw new Exception("Técnico no válido o inexistente.");
        }

        return (int)$existe['Id'];
    }

    /**
     * Emite y envía formalmente una cotización para una solicitud asignada al técnico.
     */
    public function enviarCotizacion(int $tecnicoId, array $datos): array {
        $solicitudId = isset($datos['solicitud_id']) ? (int)$datos['solicitud_id'] : 0;

        // Soporte para valor total directo o desglose de mano de obra + materiales en COP
        $manoObra = isset($datos['mano_obra']) && $datos['mano_obra'] !== '' ? (float)$datos['mano_obra'] : null;
        $materiales = isset($datos['materiales']) && $datos['materiales'] !== '' ? (float)$datos['materiales'] : null;
        $valorDirecto = isset($datos['valor_estimado']) && $datos['valor_estimado'] !== '' ? (float)$datos['valor_estimado'] : null;
        $detalle = trim((string)($datos['detalle'] ?? ''));

        if ($solicitudId <= 0) {
            throw new Exception("Selecciona una solicitud válida para cotizar.");
        }

        // 1. Validar que el valor ingresado sea numérico positivo
        if ($manoObra !== null || $materiales !== null) {
            $mo = $manoObra ?? 0.0;
            $mat = $materiales ?? 0.0;

            if (!is_finite($mo) || !is_finite($mat) || $mo < 0 || $mat < 0) {
                throw new Exception("Los valores de mano de obra y materiales deben ser numéricos positivos.");
            }
            $estimatedCost = $mo + $mat;
        } else {
            if ($valorDirecto === null || !is_finite($valorDirecto)) {
                throw new Exception("Debes ingresar un valor estimado numérico.");
            }
            $estimatedCost = $valorDirecto;
        }

        if ($estimatedCost <= 0) {
            throw new Exception("El valor estimado de la cotización debe ser mayor a $0 COP.");
        }

        $estimatedCostRedondeado = round($estimatedCost, 2);

        // Verificar que la orden pertenece estrictamente a este técnico
        $sqlOrden = "SELECT s.Id, s.ClienteId, s.TecnicoId, s.DescripcionProblema, s.Especificaciones, s.Estado,
                            cl.UsuarioId AS ClienteUsuarioId, t.UsuarioId AS TecnicoUsuarioId
                     FROM SolicitudesServicio s
                     JOIN Clientes cl ON s.ClienteId = cl.Id
                     JOIN Tecnicos t ON s.TecnicoId = t.Id
                     WHERE s.Id = :solicitudId AND s.TecnicoId = :tecnicoId
                     LIMIT 1";
        $stmtOrden = $this->conexion->prepare($sqlOrden);
        $stmtOrden->execute([
            ':solicitudId' => $solicitudId,
            ':tecnicoId' => $tecnicoId
        ]);
        $orden = $stmtOrden->fetch(PDO::FETCH_ASSOC);

        if (!$orden) {
            throw new Exception("La solicitud no existe o no está asignada a tu cuenta.");
        }

        if ($orden['Estado'] === 'Completado' || $orden['Estado'] === 'Cancelado') {
            throw new Exception("No se puede cotizar una orden ya completada o cancelada.");
        }

        $this->conexion->beginTransaction();

        try {
            $montoFormatoCOP = "$" . number_format($estimatedCostRedondeado, 0, ',', '.') . " COP";
            $resumenCotizacion = "Cotización formal enviada: " . $montoFormatoCOP;

            if ($manoObra !== null || $materiales !== null) {
                $moFmt = "$" . number_format((float)($manoObra ?? 0), 0, ',', '.') . " COP";
                $matFmt = "$" . number_format((float)($materiales ?? 0), 0, ',', '.') . " COP";
                $resumenCotizacion .= " (Mano de obra: {$moFmt}, Materiales: {$matFmt})";
            }

            if ($detalle !== '') {
                $resumenCotizacion .= " - Detalle: " . $detalle;
            }

            $specsActuales = trim((string)($orden['Especificaciones'] ?? ''));
            $nuevasSpecs = $specsActuales !== ''
                ? $specsActuales . " | " . $resumenCotizacion
                : $resumenCotizacion;

            // Intentar guardar Estado = 'Cotizado'; si el CHECK de MySQL aún no incluye 'Cotizado', usar 'Aceptado'
            $estadoObjetivo = 'Cotizado';
            $sqlUpdate = "UPDATE SolicitudesServicio
                          SET CostoEstimado = :costo,
                              Estado = :estado,
                              Especificaciones = :specs
                          WHERE Id = :id AND TecnicoId = :tecnicoId";

            try {
                $stmtUpdate = $this->conexion->prepare($sqlUpdate);
                $stmtUpdate->execute([
                    ':costo' => $estimatedCostRedondeado,
                    ':estado' => $estadoObjetivo,
                    ':specs' => $nuevasSpecs,
                    ':id' => $solicitudId,
                    ':tecnicoId' => $tecnicoId
                ]);
            } catch (PDOException $e) {
                $estadoObjetivo = 'Aceptado';
                $stmtUpdate = $this->conexion->prepare($sqlUpdate);
                $stmtUpdate->execute([
                    ':costo' => $estimatedCostRedondeado,
                    ':estado' => $estadoObjetivo,
                    ':specs' => $nuevasSpecs,
                    ':id' => $solicitudId,
                    ':tecnicoId' => $tecnicoId
                ]);
            }

            // 3. Disparar notificación automática al cliente vía MensajesChat
            $remitenteId = (int)$orden['TecnicoUsuarioId'];
            $destinatarioId = (int)$orden['ClienteUsuarioId'];
            $mensajeNotificacion = "[Notificación Automática de Cotización - Orden #{$solicitudId}] " . $resumenCotizacion;

            if ($remitenteId > 0 && $destinatarioId > 0) {
                $sqlNotif = "INSERT INTO MensajesChat (SolicitudId, RemitenteId, DestinatarioId, Contenido, Leido)
                             VALUES (:solicitudId, :remitenteId, :destinatarioId, :contenido, 0)";
                $stmtNotif = $this->conexion->prepare($sqlNotif);
                $stmtNotif->execute([
                    ':solicitudId' => $solicitudId,
                    ':remitenteId' => $remitenteId,
                    ':destinatarioId' => $destinatarioId,
                    ':contenido' => $mensajeNotificacion
                ]);
            }

            $this->conexion->commit();

            return [
                "success" => true,
                "solicitudId" => $solicitudId,
                "estimatedCost" => $estimatedCostRedondeado,
                "estado" => $estadoObjetivo,
                "notificacionEnviada" => true,
                "message" => "Cotización de {$montoFormatoCOP} enviada para la orden #{$solicitudId}. El cliente ha sido notificado automáticamente."
            ];
        } catch (Exception $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }
    }
}

// --- ENDPOINT ---
header('Content-Type: application/json; charset=utf-8');

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(["success" => false, "message" => "Método no permitido."]);
        exit;
    }

    $inputJson = json_decode(file_get_contents('php://input'), true);
    $datos = is_array($inputJson) ? $inputJson : $_POST;

    $controller = new CotizacionTecnicoController();
    $solicitadoId = isset($datos['tecnico_id']) ? (int)$datos['tecnico_id'] : (isset($_GET['id']) ? (int)$_GET['id'] : null);
    $tecnicoId = $controller->resolverTecnicoId($solicitadoId);

    echo json_encode($controller->enviarCotizacion($tecnicoId, $datos));
    exit;
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}