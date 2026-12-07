<?php
// backend/controllers/MensajesClienteController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

class MensajesClienteController {
    private $conexion;

    public function __construct() {
        iniciarSesionSegura();
        $this->conexion = obtenerConexion();
        $this->asegurarTablaMensajes();
    }

    private function asegurarTablaMensajes(): void {
        $sql = "CREATE TABLE IF NOT EXISTS MensajesSolicitud (
                    Id INT AUTO_INCREMENT PRIMARY KEY,
                    SolicitudId INT NOT NULL,
                    RemitenteUsuarioId INT NOT NULL,
                    RemitenteRol VARCHAR(20) NOT NULL,
                    Contenido TEXT NOT NULL,
                    FechaEnvio DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_solicitud (SolicitudId)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        $this->conexion->exec($sql);
    }

    public function resolverSesionCliente(): array {
        $sesionUsuario = $_SESSION['usuario'] ?? null;
        $usuarioId = (int)($sesionUsuario['id'] ?? ($_SESSION['usuario_id'] ?? 0));
        $rol = strtolower((string)($sesionUsuario['rol'] ?? ($_SESSION['rol'] ?? '')));

        if ($usuarioId < 1 || $rol !== 'cliente') {
            throw new Exception("Sesión de cliente no iniciada o no autorizada.");
        }

        $stmt = $this->conexion->prepare("SELECT Id FROM Clientes WHERE UsuarioId = :usuarioId LIMIT 1");
        $stmt->execute([':usuarioId' => $usuarioId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            throw new Exception("Perfil de cliente no encontrado.");
        }

        $nombre = (string)($sesionUsuario['nombre'] ?? '');
        if ($nombre === '') {
            $stmtU = $this->conexion->prepare("SELECT NombreCompleto FROM Usuarios WHERE Id = :id LIMIT 1");
            $stmtU->execute([':id' => $usuarioId]);
            $u = $stmtU->fetch(PDO::FETCH_ASSOC);
            $nombre = $u['NombreCompleto'] ?? 'Cliente';
        }

        return [
            'usuarioId' => $usuarioId,
            'clienteId' => (int)$row['Id'],
            'nombreUsuario' => $nombre
        ];
    }

    public function listarConversaciones(int $clienteId, string $nombreUsuario): array {
        $sql = "SELECT s.Id AS SolicitudId, s.DescripcionProblema, s.Estado,
                       COALESCE(u.NombreCompleto, 'Técnico asignado') AS NombreTecnico
                FROM SolicitudesServicio s
                LEFT JOIN Tecnicos t ON s.TecnicoId = t.Id
                LEFT JOIN Usuarios u ON t.UsuarioId = u.Id
                WHERE s.ClienteId = :clienteId
                ORDER BY s.FechaCreacion DESC, s.Id DESC";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':clienteId' => $clienteId]);
        $conversaciones = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            "success" => true,
            "clienteId" => $clienteId,
            "nombreUsuario" => $nombreUsuario,
            "conversaciones" => $conversaciones
        ];
    }

    public function listarMensajes(int $clienteId, int $solicitudId): array {
        if ($solicitudId <= 0) {
            throw new Exception("ID de solicitud inválido.");
        }

        $stmtCheck = $this->conexion->prepare("SELECT Id FROM SolicitudesServicio WHERE Id = :id AND ClienteId = :clienteId LIMIT 1");
        $stmtCheck->execute([':id' => $solicitudId, ':clienteId' => $clienteId]);
        if (!$stmtCheck->fetch(PDO::FETCH_ASSOC)) {
            throw new Exception("La conversación no pertenece a tu cuenta.");
        }

        $stmt = $this->conexion->prepare(
            "SELECT Id, SolicitudId, RemitenteUsuarioId, RemitenteRol, Contenido, FechaEnvio
             FROM MensajesSolicitud
             WHERE SolicitudId = :solicitudId
             ORDER BY FechaEnvio ASC, Id ASC"
        );
        $stmt->execute([':solicitudId' => $solicitudId]);

        return [
            "success" => true,
            "mensajes" => $stmt->fetchAll(PDO::FETCH_ASSOC)
        ];
    }

    public function enviarMensaje(int $usuarioId, int $clienteId, int $solicitudId, string $contenido): array {
        if ($solicitudId <= 0) {
            throw new Exception("Selecciona una conversación válida.");
        }
        $texto = trim($contenido);
        if ($texto === '') {
            throw new Exception("Escribe un mensaje antes de enviar.");
        }

        $stmtCheck = $this->conexion->prepare("SELECT Id FROM SolicitudesServicio WHERE Id = :id AND ClienteId = :clienteId LIMIT 1");
        $stmtCheck->execute([':id' => $solicitudId, ':clienteId' => $clienteId]);
        if (!$stmtCheck->fetch(PDO::FETCH_ASSOC)) {
            throw new Exception("No puedes enviar mensajes en una orden que no te pertenece.");
        }

        $stmt = $this->conexion->prepare(
            "INSERT INTO MensajesSolicitud (SolicitudId, RemitenteUsuarioId, RemitenteRol, Contenido)
             VALUES (:solicitudId, :usuarioId, 'cliente', :contenido)"
        );
        $stmt->execute([
            ':solicitudId' => $solicitudId,
            ':usuarioId' => $usuarioId,
            ':contenido' => $texto
        ]);

        return [
            "success" => true,
            "id" => (int)$this->conexion->lastInsertId(),
            "message" => "Mensaje enviado."
        ];
    }
}

header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new MensajesClienteController();
    $sesion = $controller->resolverSesionCliente();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (isset($_GET['solicitud_id'])) {
            echo json_encode($controller->listarMensajes($sesion['clienteId'], (int)$_GET['solicitud_id']));
            exit;
        }
        echo json_encode($controller->listarConversaciones($sesion['clienteId'], $sesion['nombreUsuario']));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        $solicitudId = (int)($datos['solicitud_id'] ?? 0);
        $contenido = (string)($datos['contenido'] ?? '');
        echo json_encode($controller->enviarMensaje($sesion['usuarioId'], $sesion['clienteId'], $solicitudId, $contenido));
        exit;
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}