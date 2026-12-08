<?php
// backend/controllers/PerfilTecnicoController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../helpers/TarifasHelper.php';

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
                       t.PrecioBaseVisita, t.TarifaPorHoraMax,
                       t.TieneUbicacionFisica, t.DireccionFisica,
                       t.ServiciosOfrecidos, t.NotasExpectativaPago,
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

        [$tarifaMin, $notasLimpias] = decodificarNotas($perfil['NotasExpectativaPago'] ?? '');
        $perfil['TarifaPorHoraMin'] = $tarifaMin;
        $perfil['NotasExpectativaPago'] = $notasLimpias;
        $perfil['TarifaHoraRango'] = formatearTarifaHoraRango(
            $tarifaMin,
            $perfil['TarifaPorHoraMax'] !== null ? (float)$perfil['TarifaPorHoraMax'] : null
        );

        return [
            "success" => true,
            "perfil"  => $perfil
        ];
    }

    public function actualizarTarifasYCondiciones(int $usuarioId, array $datos): array {
        $norm = validarYNormalizarTarifasYCondiciones($datos);

        $this->conexion->beginTransaction();
        try {
            $stLock = $this->conexion->prepare(
                "SELECT Id FROM Tecnicos WHERE UsuarioId = :usuarioId LIMIT 1 FOR UPDATE"
            );
            $stLock->execute([':usuarioId' => $usuarioId]);
            $tec = $stLock->fetch(PDO::FETCH_ASSOC);

            if (!$tec) {
                $this->conexion->rollBack();
                throw new Exception("No se encontró el perfil de técnico asociado a la cuenta.");
            }

            $tecnicoId = (int)$tec['Id'];

            $sql = "UPDATE Tecnicos
                    SET PrecioBaseVisita = :precioBase,
                        TarifaPorHoraMax = :tarifaHoraMax,
                        TieneUbicacionFisica = :tieneUbicacion,
                        DireccionFisica = :direccionFisica,
                        NotasExpectativaPago = :notasPago
                    WHERE Id = :tecnicoId";
            $stmt = $this->conexion->prepare($sql);
            $stmt->execute([
                ':precioBase'      => $norm['precioBase'],
                ':tarifaHoraMax'   => $norm['tarifaHoraMax'],
                ':tieneUbicacion'  => $norm['tieneUbicacion'],
                ':direccionFisica' => $norm['direccionFisica'],
                ':notasPago'       => $norm['notasCodificadas'],
                ':tecnicoId'       => $tecnicoId,
            ]);

            $this->conexion->commit();

            $res = $this->obtenerPerfil($usuarioId);
            return [
                "success" => true,
                "message" => "Tarifas, taller físico y condiciones de cobro sincronizados correctamente.",
                "perfil"  => $res['perfil'],
            ];
        } catch (Throwable $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }
    }

    public function actualizarPerfil(int $usuarioId, array $datos): array {
        $nombre = trim((string)($datos['nombre'] ?? ''));
        $telefono = trim((string)($datos['telefono'] ?? ''));
        $ciudad = trim((string)($datos['ciudad'] ?? ''));

        if ($nombre === '') {
            throw new Exception("El nombre completo es obligatorio.");
        }

        $incluyeTarifas = array_key_exists('precioBase', $datos)
            || array_key_exists('tarifaHoraMin', $datos)
            || array_key_exists('tarifaHoraMax', $datos)
            || array_key_exists('tieneUbicacion', $datos)
            || array_key_exists('notasPago', $datos);

        $norm = $incluyeTarifas ? validarYNormalizarTarifasYCondiciones($datos) : null;

        $this->conexion->beginTransaction();
        try {
            $sql = "UPDATE Usuarios
                    SET NombreCompleto = :nombre,
                        Telefono = :telefono,
                        Ciudad = :ciudad
                    WHERE Id = :usuarioId";
            $stmt = $this->conexion->prepare($sql);
            $stmt->execute([
                ':nombre'    => $nombre,
                ':telefono'  => $telefono !== '' ? $telefono : null,
                ':ciudad'    => $ciudad !== '' ? $ciudad : null,
                ':usuarioId' => $usuarioId
            ]);

            if ($norm !== null) {
                $stLock = $this->conexion->prepare(
                    "SELECT Id FROM Tecnicos WHERE UsuarioId = :usuarioId LIMIT 1 FOR UPDATE"
                );
                $stLock->execute([':usuarioId' => $usuarioId]);
                $tec = $stLock->fetch(PDO::FETCH_ASSOC);

                if (!$tec) {
                    $this->conexion->rollBack();
                    throw new Exception("No se encontró el perfil de técnico asociado a la cuenta.");
                }

                $stTec = $this->conexion->prepare(
                    "UPDATE Tecnicos
                     SET PrecioBaseVisita = :precioBase,
                         TarifaPorHoraMax = :tarifaHoraMax,
                         TieneUbicacionFisica = :tieneUbicacion,
                         DireccionFisica = :direccionFisica,
                         NotasExpectativaPago = :notasPago
                     WHERE Id = :tecnicoId"
                );
                $stTec->execute([
                    ':precioBase'      => $norm['precioBase'],
                    ':tarifaHoraMax'   => $norm['tarifaHoraMax'],
                    ':tieneUbicacion'  => $norm['tieneUbicacion'],
                    ':direccionFisica' => $norm['direccionFisica'],
                    ':notasPago'       => $norm['notasCodificadas'],
                    ':tecnicoId'       => (int)$tec['Id'],
                ]);
            }

            $this->conexion->commit();
        } catch (Throwable $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }

        if (isset($_SESSION['usuario']) && is_array($_SESSION['usuario'])) {
            $_SESSION['usuario']['nombre'] = $nombre;
        }

        $res = $this->obtenerPerfil($usuarioId);
        return [
            "success" => true,
            "message" => $norm !== null
                ? "Perfil, tarifas y condiciones actualizados correctamente."
                : "Datos personales actualizados correctamente.",
            "perfil"  => $res['perfil'],
        ];
    }
}

header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new PerfilTecnicoController();
    $usuarioId = $controller->resolverUsuarioId();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->obtenerPerfil($usuarioId), JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        $accion = (string)($datos['accion'] ?? '');

        if ($accion === 'actualizar_tarifas') {
            echo json_encode($controller->actualizarTarifasYCondiciones($usuarioId, $datos), JSON_UNESCAPED_UNICODE);
            exit;
        }

        echo json_encode($controller->actualizarPerfil($usuarioId, $datos), JSON_UNESCAPED_UNICODE);
        exit;
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}