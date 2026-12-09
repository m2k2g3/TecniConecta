<?php
// backend/controllers/ServiciosTecnicoController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../helpers/TarifasHelper.php';

class ServiciosTecnicoController {
    private $conexion;

    public function __construct() {
        iniciarSesionSegura();
        $this->conexion = obtenerConexion();
    }

    public function resolverTecnicoId(): int {
        $sesionUsuario = $_SESSION['usuario'] ?? null;
        $usuarioSesionId = (int)($sesionUsuario['id'] ?? ($_SESSION['usuario_id'] ?? 0));
        $rolSesion = strtolower((string)($sesionUsuario['rol'] ?? ($_SESSION['rol'] ?? '')));

        if ($usuarioSesionId < 1 || $rolSesion !== 'tecnico') {
            throw new Exception("Sesión de técnico no iniciada o no autorizada.");
        }

        $sql = "SELECT Id FROM Tecnicos WHERE UsuarioId = :usuarioId LIMIT 1";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':usuarioId' => $usuarioSesionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            throw new Exception("No se encontró el perfil de técnico para la sesión activa.");
        }

        return (int)$row['Id'];
    }

    public function obtenerNombreUsuarioSesion(): string {
        $sesionUsuario = $_SESSION['usuario'] ?? [];
        if (!empty($sesionUsuario['nombre'])) {
            return (string)$sesionUsuario['nombre'];
        }
        $usuarioSesionId = (int)($sesionUsuario['id'] ?? ($_SESSION['usuario_id'] ?? 0));
        if ($usuarioSesionId > 0) {
            $stmt = $this->conexion->prepare("SELECT NombreCompleto FROM Usuarios WHERE Id = :id LIMIT 1");
            $stmt->execute([':id' => $usuarioSesionId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row && !empty($row['NombreCompleto'])) {
                return (string)$row['NombreCompleto'];
            }
        }
        return 'Técnico';
    }

    public function obtenerConfiguracion(int $tecnicoId): array {
        $sql = "SELECT TieneUbicacionFisica, DireccionFisica, ServiciosOfrecidos,
                       PrecioBaseVisita, TarifaPorHoraMax, NotasExpectativaPago
                FROM Tecnicos
                WHERE Id = :tecnicoId
                LIMIT 1";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':tecnicoId' => $tecnicoId]);
        $cfg = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$cfg) {
            throw new Exception("Técnico no encontrado.");
        }

        [$tarifaMin, $notasLimpias] = decodificarNotas($cfg['NotasExpectativaPago'] ?? '');
        $cfg['TarifaPorHoraMin'] = $tarifaMin;
        $cfg['NotasExpectativaPago'] = $notasLimpias;

        return [
            "success" => true,
            "tecnicoId" => $tecnicoId,
            "nombreUsuario" => $this->obtenerNombreUsuarioSesion(),
            "configuracion" => $cfg
        ];
    }

    public function guardarConfiguracion(int $tecnicoId, array $datos): array {
        $serviciosOfrecidos = trim((string)($datos['serviciosOfrecidos'] ?? ''));
        $norm = validarYNormalizarTarifasYCondiciones($datos);

        $this->conexion->beginTransaction();
        try {
            $stLock = $this->conexion->prepare("SELECT Id FROM Tecnicos WHERE Id = :tecnicoId LIMIT 1 FOR UPDATE");
            $stLock->execute([':tecnicoId' => $tecnicoId]);
            if (!$stLock->fetch(PDO::FETCH_ASSOC)) {
                $this->conexion->rollBack();
                throw new Exception("Técnico no encontrado.");
            }

            $sql = "UPDATE Tecnicos
                    SET TieneUbicacionFisica = :tieneUbicacion,
                        DireccionFisica = :direccionFisica,
                        ServiciosOfrecidos = :serviciosOfrecidos,
                        PrecioBaseVisita = :precioBase,
                        TarifaPorHoraMax = :tarifaHoraMax,
                        NotasExpectativaPago = :notasPago
                    WHERE Id = :tecnicoId";

            $stmt = $this->conexion->prepare($sql);
            $stmt->execute([
                ':tieneUbicacion'     => $norm['tieneUbicacion'],
                ':direccionFisica'    => $norm['direccionFisica'],
                ':serviciosOfrecidos' => $serviciosOfrecidos !== '' ? $serviciosOfrecidos : null,
                ':precioBase'         => $norm['precioBase'],
                ':tarifaHoraMax'      => $norm['tarifaHoraMax'],
                ':notasPago'          => $norm['notasCodificadas'],
                ':tecnicoId'          => $tecnicoId
            ]);

            $this->conexion->commit();
        } catch (Throwable $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }

        return [
            "success" => true,
            "message" => "Configuración de servicios, tarifas y condiciones guardada correctamente."
        ];
    }
}

header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new ServiciosTecnicoController();
    $tecnicoId = $controller->resolverTecnicoId();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->obtenerConfiguracion($tecnicoId));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        echo json_encode($controller->guardarConfiguracion($tecnicoId, $datos));
        exit;
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}