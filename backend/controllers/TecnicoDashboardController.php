<?php
// backend/controllers/TecnicoDashboardController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

class TecnicoDashboardController {
    private $conexion;

    // Secuencia válida de avance operativo
    private const TRANSICIONES_AVANCE = [
        'Pendiente'  => ['siguiente' => 'Aceptado',   'etiqueta' => 'En Camino'],
        'Aceptado'   => ['siguiente' => 'EnProceso',  'etiqueta' => 'En Domicilio'],
        'EnProceso'  => ['siguiente' => 'Completado', 'etiqueta' => 'Completado'],
        'Completado' => ['siguiente' => null,         'etiqueta' => null]
    ];

    public function __construct() {
        iniciarSesionSegura();
        $this->conexion = obtenerConexion();
    }

    /**
     * Resuelve el Tecnico.Id real a partir de la sesión activa del técnico.
     */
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
            throw new Exception("Perfil de técnico no encontrado para el usuario en sesión.");
        }

        return (int)$row['Id'];
    }

    public function obtenerDatosDashboard(int $tecnicoId): array {
        // 1. Datos del técnico + categoría (LEFT JOIN para técnicos sin categoría aún)
        $sqlTecnico = "SELECT t.Id AS TecnicoId, u.NombreCompleto, u.CorreoElectronico, u.Telefono, u.Ciudad,
                              u.UrlFotoPerfil, t.AnosExperiencia, t.PrecioBaseVisita, t.TarifaPorHoraMax,
                              t.EstadoVerificacion, t.TieneUbicacionFisica, t.DireccionFisica,
                              t.ServiciosOfrecidos, t.NotasExpectativaPago,
                              COALESCE(c.Nombre, 'Especialidad por definir') AS CategoriaNombre,
                              0 AS CalificacionPromedio,
                              0 AS TotalResenas
                       FROM Tecnicos t
                       JOIN Usuarios u ON t.UsuarioId = u.Id
                       LEFT JOIN Categorias c ON t.CategoriaId = c.Id
                       WHERE t.Id = :tecnicoId
                       LIMIT 1";

        $stmt = $this->conexion->prepare($sqlTecnico);
        $stmt->execute([':tecnicoId' => $tecnicoId]);
        $tecnico = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$tecnico) {
            throw new Exception("Técnico no encontrado.");
        }

        // 2. Catálogo del técnico
        $sqlCatalogo = "SELECT Id, Titulo, Descripcion, Precio, UrlImagen, FechaCreacion
                        FROM ItemsCatalogoTecnico
                        WHERE TecnicoId = :tecnicoId
                        ORDER BY FechaCreacion DESC";
        $stmtCat = $this->conexion->prepare($sqlCatalogo);
        $stmtCat->execute([':tecnicoId' => $tecnicoId]);
        $catalogo = $stmtCat->fetchAll(PDO::FETCH_ASSOC);

        // 3. Solicitudes filtradas ESTRICTAMENTE por s.TecnicoId = :tecnicoId
        $sqlSolicitudes = "SELECT s.Id, s.ClienteId, s.TecnicoId, s.CategoriaId,
                                  s.DescripcionProblema, s.Especificaciones, s.TipoServicio,
                                  s.Direccion, s.FechaProgramada, s.NivelUrgencia,
                                  s.MetodoPago, s.CostoEstimado, s.Estado, s.FechaCreacion,
                                  u.NombreCompleto AS NombreCliente, u.Telefono AS TelefonoCliente
                           FROM SolicitudesServicio s
                           JOIN Clientes cl ON s.ClienteId = cl.Id
                           JOIN Usuarios u ON cl.UsuarioId = u.Id
                           WHERE s.TecnicoId = :tecnicoId
                           ORDER BY s.FechaCreacion DESC";
        $stmtSol = $this->conexion->prepare($sqlSolicitudes);
        $stmtSol->execute([':tecnicoId' => $tecnicoId]);
        $solicitudes = $stmtSol->fetchAll(PDO::FETCH_ASSOC);

        $cotizacionesPendientes = 0;
        $trabajosEnEjecucion = 0;
        $ingresosMes = 0.0;

        foreach ($solicitudes as &$sol) {
            $estadoActual = $sol['Estado'];
            $sinCotizacion = ($sol['CostoEstimado'] === null || (float)$sol['CostoEstimado'] <= 0);

            if ($estadoActual !== 'Cancelado' && $estadoActual !== 'Completado' && ($estadoActual === 'Pendiente' || $sinCotizacion)) {
                $cotizacionesPendientes++;
            }

            if (in_array($estadoActual, ['Aceptado', 'EnProceso'], true)) {
                $trabajosEnEjecucion++;
            }

            if ($estadoActual === 'Completado' && $sol['CostoEstimado'] !== null) {
                $ingresosMes += (float)$sol['CostoEstimado'];
            }

            $transicion = self::TRANSICIONES_AVANCE[$estadoActual] ?? ['siguiente' => null, 'etiqueta' => null];
            $sol['SiguienteEstadoBD'] = $transicion['siguiente'];
            $sol['EtiquetaSiguienteEstado'] = $transicion['etiqueta'];
        }
        unset($sol);

        return [
            "success" => true,
            "tecnicoId" => $tecnicoId,
            "tecnico" => $tecnico,
            "catalogo" => $catalogo,
            "solicitudes" => $solicitudes,
            "estadisticas" => [
                "totales" => count($solicitudes),
                "cotizacionesPendientes" => $cotizacionesPendientes,
                "trabajosEnEjecucion" => $trabajosEnEjecucion,
                "publicados" => count($catalogo),
                "ingresosMes" => $ingresosMes
            ]
        ];
    }

    public function emitirCotizacion(int $tecnicoId, int $solicitudId, float $montoCop, ?string $nota = null): array {
        if ($solicitudId <= 0 || $montoCop <= 0) {
            throw new Exception("Ingresa un valor válido en pesos COP mayor a 0.");
        }

        $sqlVerify = "SELECT Id, Estado, Especificaciones FROM SolicitudesServicio WHERE Id = :id AND TecnicoId = :tecnicoId LIMIT 1";
        $stmtVerify = $this->conexion->prepare($sqlVerify);
        $stmtVerify->execute([
            ':id' => $solicitudId,
            ':tecnicoId' => $tecnicoId
        ]);
        $orden = $stmtVerify->fetch(PDO::FETCH_ASSOC);

        if (!$orden) {
            throw new Exception("La orden no existe o no pertenece a tu cuenta de técnico.");
        }

        if ($orden['Estado'] === 'Cancelado' || $orden['Estado'] === 'Completado') {
            throw new Exception("No se puede cotizar una orden ya finalizada o cancelada.");
        }

        $specsActuales = $orden['Especificaciones'] ?? '';
        if ($nota !== null && trim($nota) !== '') {
            $lineaNota = "Cotización: $" . number_format($montoCop, 0, ',', '.') . " COP - " . trim($nota);
            $specsActuales = $specsActuales !== '' ? $specsActuales . " | " . $lineaNota : $lineaNota;
        }

        $nuevoEstado = ($orden['Estado'] === 'Pendiente') ? 'Aceptado' : $orden['Estado'];

        $sqlUpdate = "UPDATE SolicitudesServicio
                      SET CostoEstimado = :monto,
                          Estado = :estado,
                          Especificaciones = :specs
                      WHERE Id = :id AND TecnicoId = :tecnicoId";

        $stmtUpdate = $this->conexion->prepare($sqlUpdate);
        $stmtUpdate->execute([
            ':monto' => round($montoCop, 2),
            ':estado' => $nuevoEstado,
            ':specs' => $specsActuales,
            ':id' => $solicitudId,
            ':tecnicoId' => $tecnicoId
        ]);

        return [
            "success" => true,
            "message" => "Cotización de $" . number_format($montoCop, 0, ',', '.') . " COP enviada para la orden #" . $solicitudId . "."
        ];
    }

    public function avanzarEstado(int $tecnicoId, int $solicitudId): array {
        if ($solicitudId <= 0) {
            throw new Exception("ID de solicitud inválido.");
        }

        $sqlVerify = "SELECT Id, Estado, Especificaciones FROM SolicitudesServicio WHERE Id = :id AND TecnicoId = :tecnicoId LIMIT 1";
        $stmtVerify = $this->conexion->prepare($sqlVerify);
        $stmtVerify->execute([
            ':id' => $solicitudId,
            ':tecnicoId' => $tecnicoId
        ]);
        $orden = $stmtVerify->fetch(PDO::FETCH_ASSOC);

        if (!$orden) {
            throw new Exception("La orden no existe o no te pertenece.");
        }

        $estadoActual = $orden['Estado'];
        $transicion = self::TRANSICIONES_AVANCE[$estadoActual] ?? null;

        if (!$transicion || $transicion['siguiente'] === null) {
            throw new Exception("Esta orden ya alcanzó su estado final.");
        }

        $estadoBD = $transicion['siguiente'];
        $etiquetaPaso = $transicion['etiqueta'];

        $specsActuales = $orden['Especificaciones'] ?? '';
        $hitoTexto = "Avance: " . $etiquetaPaso . " (" . date('d/m/Y H:i') . ")";
        $specsActualizadas = $specsActuales !== '' ? $specsActuales . " | " . $hitoTexto : $hitoTexto;

        $sqlUpdate = "UPDATE SolicitudesServicio
                      SET Estado = :estado,
                          Especificaciones = :specs
                      WHERE Id = :id AND TecnicoId = :tecnicoId";

        $stmtUpdate = $this->conexion->prepare($sqlUpdate);
        $stmtUpdate->execute([
            ':estado' => $estadoBD,
            ':specs' => $specsActualizadas,
            ':id' => $solicitudId,
            ':tecnicoId' => $tecnicoId
        ]);

        return [
            "success" => true,
            "estadoActual" => $estadoBD,
            "etiquetaAvance" => $etiquetaPaso,
            "message" => "Orden #" . $solicitudId . " actualizada a: " . $etiquetaPaso . "."
        ];
    }
}

// --- ROUTER DE PETICIONES ---
header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new TecnicoDashboardController();
    $tecnicoId = $controller->resolverTecnicoId();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->obtenerDatosDashboard($tecnicoId));
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $datos = is_array($input) ? $input : $_POST;
        $accion = $datos['accion'] ?? '';

        if ($accion === 'cotizar') {
            $solicitudId = (int)($datos['solicitud_id'] ?? 0);
            $montoCop = (float)($datos['monto_cop'] ?? ($datos['valor_estimado'] ?? 0));
            $nota = isset($datos['nota']) ? (string)$datos['nota'] : (isset($datos['detalle']) ? (string)$datos['detalle'] : null);
            echo json_encode($controller->emitirCotizacion($tecnicoId, $solicitudId, $montoCop, $nota));
            exit;
        }

        if ($accion === 'avanzar_estado') {
            $solicitudId = (int)($datos['solicitud_id'] ?? 0);
            echo json_encode($controller->avanzarEstado($tecnicoId, $solicitudId));
            exit;
        }

        throw new Exception("Acción no reconocida.");
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
}