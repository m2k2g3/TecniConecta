<?php
// backend/controllers/PerfilTecnicoController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

class PerfilTecnicoController {
    private $conexion;

    public function __construct() {
        iniciarSesionSegura();
        $this->conexion = obtenerConexion();
    }

    public function resolverUsuarioId(): int {
        $sesionUsuario = $_SESSION['usuario'] ?? null;
        $usuarioSesionId = (int)($sesionUsuario['id'] ?? ($_SESSION['usuario_id'] ?? 0));
        $rolSesion = strtolower((string)($sesionUsuario['rol'] ?? ($_SESSION['rol'] ?? '')));

        if ($usuarioSesionId < 1 || $rolSesion !== 'tecnico') {
            throw new Exception("Sesión de técnico no iniciada o no autorizada.");
        }

        return $usuarioSesionId;
    }

    public function obtenerPerfil(int $usuarioId): array {
        $sql = "SELECT u.Id AS UsuarioId, u.NombreCompleto, u.CorreoElectronico, u.Telefono, u.Ciudad, u.UrlFotoPerfil,
                       t.Id AS TecnicoId, t.EstadoVerificacion,
                       COALESCE(c.Nombre, 'Especialidad por definir') AS CategoriaNombre
                FROM Usuarios u
                LEFT JOIN Tecnicos t ON t.UsuarioId = u.Id
                LEFT JOIN Categorias c ON t.CategoriaId = c.Id
                WHERE u.Id = :usuarioId
                LIMIT 1";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':usuarioId' => $usuarioId]);
        $perfil = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$perfil) {
            throw new Exception("Usuario no encontrado.");
        }

        return [
            "success" => true,
            "perfil" => $perfil
        ];
    }

    public function actualizarPerfil(int $usuarioId, array $datos): array {
        $nombre = trim((string)($datos['nombre'] ?? ''));
        $telefono = trim((string)($datos['telefono'] ?? ''));
        $ciudad = trim((string)($datos['ciudad'] ?? ''));

        if ($nombre === '') {
            throw new Exception("El nombre completo es obligatorio.");
        }

        $sql = "UPDATE Usuarios
                SET NombreCompleto = :nombre,
                    Telefono = :telefono,
                    Ciudad = :ciudad
                WHERE Id = :usuarioId";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([
            ':nombre' => $nombre,
            ':telefono' => $telefono !== '' ? $telefono : null,
            ':ciudad' => $ciudad !== '' ? $ciudad : null,
            ':usuarioId' => $usuarioId
        ]);

        if (isset($_SESSION['usuario']) && is_array($_SESSION['usuario'])) {
            $_SESSION['usuario']['nombre'] = $nombre;
        }

        return [
            "success" => true,
            "message" => "Datos personales actualizados correctamente."
        ];
    }
}

header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new PerfilTecnicoController();
    $usuarioId = $controller->resolverUsuarioId();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->obtenerPerfil($usuarioId));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        echo json_encode($controller->actualizarPerfil($usuarioId, $datos));
        exit;
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}