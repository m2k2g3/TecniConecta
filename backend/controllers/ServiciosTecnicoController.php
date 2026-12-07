<?php
// backend/controllers/ServiciosTecnicoController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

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

        return [
            "success" => true,
            "tecnicoId" => $tecnicoId,
            "nombreUsuario" => $this->obtenerNombreUsuarioSesion(),
            "configuracion" => $cfg
        ];
    }

    public function guardarConfiguracion(int $tecnicoId, array $datos): array {
        $tieneUbicacion = !empty($datos['tieneUbicacion']) ? 1 : 0;
        $direccionFisica = trim((string)($datos['direccionFisica'] ?? ''));
        $serviciosOfrecidos = trim((string)($datos['serviciosOfrecidos'] ?? ''));
        $precioBase = isset($datos['precioBase']) && $datos['precioBase'] !== '' ? (float)$datos['precioBase'] : 0.0;
        $tarifaHora = isset($datos['tarifaHora']) && $datos['tarifaHora'] !== '' ? (float)$datos['tarifaHora'] : 0.0;
        $notasPago = trim((string)($datos['notasPago'] ?? ''));

        if ($precioBase < 0 || $tarifaHora < 0) {
            throw new Exception("Las tarifas en COP no pueden ser negativas.");
        }

        if ($tieneUbicacion === 1 && $direccionFisica === '') {
            throw new Exception("Ingresa la dirección de tu taller o local si indicas que tienes punto físico.");
        }

        $sql = "UPDATE Tecnicos
                SET TieneUbicacionFisica = :tieneUbicacion,
                    DireccionFisica = :direccionFisica,
                    ServiciosOfrecidos = :serviciosOfrecidos,
                    PrecioBaseVisita = :precioBase,
                    TarifaPorHoraMax = :tarifaHora,
                    NotasExpectativaPago = :notasPago
                WHERE Id = :tecnicoId";

        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([
            ':tieneUbicacion' => $tieneUbicacion,
            ':direccionFisica' => $direccionFisica !== '' ? $direccionFisica : null,
            ':serviciosOfrecidos' => $serviciosOfrecidos !== '' ? $serviciosOfrecidos : null,
            ':precioBase' => round($precioBase, 2),
            ':tarifaHora' => $tarifaHora > 0 ? round($tarifaHora, 2) : null,
            ':notasPago' => $notasPago !== '' ? $notasPago : null,
            ':tecnicoId' => $tecnicoId
        ]);

        return [
            "success" => true,
            "message" => "Configuración de servicios y tarifas guardada correctamente."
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