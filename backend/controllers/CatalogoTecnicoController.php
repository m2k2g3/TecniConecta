<?php
// backend/controllers/CatalogoTecnicoController.php
require_once __DIR__ . '/../../config/conexion.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

class CatalogoTecnicoController {
    private $conexion;

    private const EXTENSIONES_PERMITIDAS = ['jpg', 'jpeg', 'png', 'webp'];
    private const MIME_PERMITIDOS = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];
    private const TAMANO_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

    public function __construct() {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
    }

    /**
     * Resuelve el Tecnico.Id real de la sesión (o ID de prueba si aún no hay login activo).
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
            throw new Exception("Técnico no válido.");
        }

        return (int)$existe['Id'];
    }

    /**
     * Lista exclusivamente los trabajos del catálogo pertenecientes al técnico en sesión.
     */
    public function listar(int $tecnicoId): array {
        $sql = "SELECT Id, TecnicoId, Titulo, Descripcion, Precio, UrlImagen, FechaCreacion
                FROM ItemsCatalogoTecnico
                WHERE TecnicoId = :tecnicoId
                ORDER BY FechaCreacion DESC, Id DESC";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':tecnicoId' => $tecnicoId]);
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            "success" => true,
            "tecnicoId" => $tecnicoId,
            "items" => $items
        ];
    }

    /**
     * Crea un nuevo trabajo en el catálogo y guarda su imagen en /uploads/catalog/.
     */
    public function crear(int $tecnicoId, array $datos, ?array $archivoImagen): array {
        $titulo = trim($datos['titulo'] ?? '');
        $descripcion = trim($datos['descripcion'] ?? '');
        $precio = isset($datos['precio']) ? (float)$datos['precio'] : 0.0;

        if ($titulo === '') {
            throw new Exception("El título del trabajo es obligatorio.");
        }

        if ($precio <= 0) {
            throw new Exception("Ingresa un precio referencial en COP mayor a 0.");
        }

        $rutaRelativaBD = null;
        $rutaFisicaGuardada = null;

        if ($archivoImagen && isset($archivoImagen['error']) && $archivoImagen['error'] !== UPLOAD_ERR_NO_FILE) {
            if ($archivoImagen['error'] !== UPLOAD_ERR_OK) {
                throw new Exception("Error al subir la imagen al servidor.");
            }

            if ($archivoImagen['size'] > self::TAMANO_MAX_BYTES) {
                throw new Exception("La imagen supera el tamaño máximo permitido de 10 MB.");
            }

            $extension = strtolower(pathinfo($archivoImagen['name'], PATHINFO_EXTENSION));
            if (!in_array($extension, self::EXTENSIONES_PERMITIDAS, true)) {
                throw new Exception("Formato de imagen no válido. Usa JPG, JPEG, PNG o WEBP.");
            }

            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mimeDetectado = $finfo ? finfo_file($finfo, $archivoImagen['tmp_name']) : null;
            if ($finfo) {
                finfo_close($finfo);
            }
            if ($mimeDetectado && !in_array($mimeDetectado, self::MIME_PERMITIDOS, true)) {
                throw new Exception("El archivo adjunto no es una imagen válida.");
            }

            $carpetaAbsoluta = __DIR__ . '/../../uploads/catalog/';
            if (!is_dir($carpetaAbsoluta) && !mkdir($carpetaAbsoluta, 0755, true)) {
                throw new Exception("No se pudo crear la carpeta /uploads/catalog/.");
            }

            $nombreUnico = uniqid('cat_', true) . '.' . $extension;
            $rutaFisicaGuardada = $carpetaAbsoluta . $nombreUnico;

            if (!move_uploaded_file($archivoImagen['tmp_name'], $rutaFisicaGuardada)) {
                throw new Exception("No se pudo mover la imagen a /uploads/catalog/.");
            }

            $rutaRelativaBD = 'uploads/catalog/' . $nombreUnico;
        }

        try {
            $sql = "INSERT INTO ItemsCatalogoTecnico (TecnicoId, Titulo, Descripcion, Precio, UrlImagen)
                    VALUES (:tecnicoId, :titulo, :descripcion, :precio, :urlImagen)";
            $stmt = $this->conexion->prepare($sql);
            $stmt->execute([
                ':tecnicoId'   => $tecnicoId,
                ':titulo'      => $titulo,
                ':descripcion' => $descripcion !== '' ? $descripcion : null,
                ':precio'      => round($precio, 2),
                ':urlImagen'   => $rutaRelativaBD
            ]);

            $nuevoId = (int)$this->conexion->lastInsertId();

            return [
                "success" => true,
                "id" => $nuevoId,
                "message" => "Trabajo publicado en tu catálogo correctamente."
            ];
        } catch (Exception $e) {
            if ($rutaFisicaGuardada && file_exists($rutaFisicaGuardada)) {
                @unlink($rutaFisicaGuardada);
            }
            throw $e;
        }
    }

    /**
     * Elimina un trabajo del catálogo verificando que pertenezca al técnico en sesión.
     */
    public function eliminar(int $tecnicoId, int $itemId): array {
        if ($itemId <= 0) {
            throw new Exception("ID de trabajo inválido.");
        }

        $sqlBuscar = "SELECT Id, UrlImagen FROM ItemsCatalogoTecnico WHERE Id = :id AND TecnicoId = :tecnicoId LIMIT 1";
        $stmtBuscar = $this->conexion->prepare($sqlBuscar);
        $stmtBuscar->execute([
            ':id' => $itemId,
            ':tecnicoId' => $tecnicoId
        ]);
        $item = $stmtBuscar->fetch(PDO::FETCH_ASSOC);

        if (!$item) {
            throw new Exception("El trabajo no existe o no pertenece a tu catálogo.");
        }

        $sqlDelete = "DELETE FROM ItemsCatalogoTecnico WHERE Id = :id AND TecnicoId = :tecnicoId";
        $stmtDelete = $this->conexion->prepare($sqlDelete);
        $stmtDelete->execute([
            ':id' => $itemId,
            ':tecnicoId' => $tecnicoId
        ]);

        // Eliminar archivo físico si está en uploads/catalog/
        if (!empty($item['UrlImagen'])) {
            $rel = ltrim((string)$item['UrlImagen'], '/');
            if (strpos($rel, 'uploads/catalog/') === 0) {
                $rutaArchivo = __DIR__ . '/../../' . $rel;
                if (file_exists($rutaArchivo) && is_file($rutaArchivo)) {
                    @unlink($rutaArchivo);
                }
            }
        }

        return [
            "success" => true,
            "message" => "Trabajo eliminado de tu catálogo."
        ];
    }
}

// --- ROUTER DE PETICIONES ---
header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new CatalogoTecnicoController();
    $solicitadoId = isset($_GET['id']) ? (int)$_GET['id'] : (isset($_POST['tecnico_id']) ? (int)$_POST['tecnico_id'] : null);
    $tecnicoId = $controller->resolverTecnicoId($solicitadoId);

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->listar($tecnicoId));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $inputJson = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($inputJson) ? $inputJson : $_POST;
        $accion = $datos['accion'] ?? 'crear';

        if ($accion === 'crear') {
            $archivoImagen = $_FILES['imagen'] ?? null;
            echo json_encode($controller->crear($tecnicoId, $datos, $archivoImagen));
            exit;
        }

        if ($accion === 'eliminar') {
            $itemId = (int)($datos['id'] ?? 0);
            echo json_encode($controller->eliminar($tecnicoId, $itemId));
            exit;
        }

        throw new Exception("Acción no válida.");
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}