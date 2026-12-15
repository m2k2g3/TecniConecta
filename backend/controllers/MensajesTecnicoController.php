<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

class MensajesTecnicoController {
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
                    Leido TINYINT(1) NOT NULL DEFAULT 0,
                    INDEX idx_solicitud (SolicitudId)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        $this->conexion->exec($sql);

        $stmt = $this->conexion->query(
            "SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'MensajesSolicitud'
               AND COLUMN_NAME = 'Leido'"
        );
        if (!$stmt->fetch(PDO::FETCH_ASSOC)) {
            $this->conexion->exec(
                "ALTER TABLE MensajesSolicitud
                 ADD COLUMN Leido TINYINT(1) NOT NULL DEFAULT 0"
            );
            $this->conexion->exec("UPDATE MensajesSolicitud SET Leido = 1");
        }
    }

    public function resolverSesionTecnico(): array {
        $sesionUsuario = $_SESSION['usuario'] ?? null;
        $usuarioId = (int)($sesionUsuario['id'] ?? ($_SESSION['usuario_id'] ?? 0));
        $rol = strtolower((string)($sesionUsuario['rol'] ?? ($_SESSION['rol'] ?? '')));

        if ($usuarioId < 1 || $rol !== 'tecnico') {
            throw new Exception("Sesión de técnico no iniciada o no autorizada.");
        }

        $stmt = $this->conexion->prepare("SELECT Id FROM Tecnicos WHERE UsuarioId = :usuarioId LIMIT 1");
        $stmt->execute([':usuarioId' => $usuarioId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            throw new Exception("Perfil de técnico no encontrado.");
        }

        $nombre = (string)($sesionUsuario['nombre'] ?? '');
        if ($nombre === '') {
            $stmtU = $this->conexion->prepare("SELECT NombreCompleto FROM Usuarios WHERE Id = :id LIMIT 1");
            $stmtU->execute([':id' => $usuarioId]);
            $u = $stmtU->fetch(PDO::FETCH_ASSOC);
            $nombre = $u['NombreCompleto'] ?? 'Técnico';
        }

        return [
            'usuarioId' => $usuarioId,
            'tecnicoId' => (int)$row['Id'],
            'nombreUsuario' => $nombre
        ];
    }

    public function listarConversaciones(int $tecnicoId, int $usuarioId, string $nombreUsuario): array {
        $sql = "SELECT s.Id AS SolicitudId, s.DescripcionProblema, s.Estado,
                       u.NombreCompleto AS NombreCliente,
                       COALESCE(
                           (SELECT MAX(m.FechaEnvio)
                            FROM MensajesSolicitud m
                            WHERE m.SolicitudId = s.Id),
                           s.FechaCreacion
                       ) AS UltimaInteraccion,
                       (SELECT COUNT(*)
                        FROM MensajesSolicitud m
                        WHERE m.SolicitudId = s.Id
                          AND m.RemitenteUsuarioId <> :usuarioId
                          AND m.Leido = 0) AS MensajesNoLeidos
                FROM SolicitudesServicio s
                JOIN Clientes cl ON s.ClienteId = cl.Id
                JOIN Usuarios u ON cl.UsuarioId = u.Id
                WHERE s.TecnicoId = :tecnicoId
                  AND (
                      LOWER(s.Estado) IN ('pendiente', 'cotizado', 'aceptado', 'enproceso')
                      OR EXISTS (
                          SELECT 1 FROM MensajesSolicitud m
                          WHERE m.SolicitudId = s.Id
                      )
                  )
                ORDER BY UltimaInteraccion DESC, s.Id DESC";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([
            ':tecnicoId' => $tecnicoId,
            ':usuarioId' => $usuarioId
        ]);
        $conversaciones = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            "success" => true,
            "tecnicoId" => $tecnicoId,
            "nombreUsuario" => $nombreUsuario,
            "conversaciones" => $conversaciones
        ];
    }

    public function listarMensajes(int $tecnicoId, int $usuarioId, int $solicitudId): array {
        if ($solicitudId <= 0) {
            throw new Exception("ID de solicitud inválido.");
        }

        $stmtCheck = $this->conexion->prepare("SELECT Id FROM SolicitudesServicio WHERE Id = :id AND TecnicoId = :tecnicoId LIMIT 1");
        $stmtCheck->execute([':id' => $solicitudId, ':tecnicoId' => $tecnicoId]);
        if (!$stmtCheck->fetch(PDO::FETCH_ASSOC)) {
            throw new Exception("La conversación no pertenece a tu cuenta.");
        }

        $stmtLeidos = $this->conexion->prepare(
            "UPDATE MensajesSolicitud
             SET Leido = 1
             WHERE SolicitudId = :solicitudId
               AND RemitenteUsuarioId <> :usuarioId
               AND Leido = 0"
        );
        $stmtLeidos->execute([
            ':solicitudId' => $solicitudId,
            ':usuarioId' => $usuarioId
        ]);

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

    public function enviarMensaje(int $usuarioId, int $tecnicoId, int $solicitudId, string $contenido): array {
        if ($solicitudId <= 0) {
            throw new Exception("Selecciona una conversación válida.");
        }
        $texto = trim($contenido);
        if ($texto === '') {
            throw new Exception("Escribe un mensaje antes de enviar.");
        }

        $stmtCheck = $this->conexion->prepare("SELECT Id FROM SolicitudesServicio WHERE Id = :id AND TecnicoId = :tecnicoId LIMIT 1");
        $stmtCheck->execute([':id' => $solicitudId, ':tecnicoId' => $tecnicoId]);
        if (!$stmtCheck->fetch(PDO::FETCH_ASSOC)) {
            throw new Exception("No puedes enviar mensajes en una orden que no te pertenece.");
        }

        $stmt = $this->conexion->prepare(
            "INSERT INTO MensajesSolicitud (SolicitudId, RemitenteUsuarioId, RemitenteRol, Contenido)
             VALUES (:solicitudId, :usuarioId, 'tecnico', :contenido)"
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
    $controller = new MensajesTecnicoController();
    $sesion = $controller->resolverSesionTecnico();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (isset($_GET['solicitud_id'])) {
            echo json_encode($controller->listarMensajes($sesion['tecnicoId'], $sesion['usuarioId'], (int)$_GET['solicitud_id']));
            exit;
        }
        echo json_encode($controller->listarConversaciones($sesion['tecnicoId'], $sesion['usuarioId'], $sesion['nombreUsuario']));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        $solicitudId = (int)($datos['solicitud_id'] ?? 0);
        $contenido = (string)($datos['contenido'] ?? '');
        echo json_encode($controller->enviarMensaje($sesion['usuarioId'], $sesion['tecnicoId'], $solicitudId, $contenido));
        exit;
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}