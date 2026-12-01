<?php
// backend/controllers/TecnicoDashboardController.php
require_once __DIR__ . '/../../config/conexion.php';

session_start();

class TecnicoDashboardController {
    private $conexion;

    public function __construct() {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
    }

    public function obtenerDatosDashboard($tecnicoId) {
        try {
            // 1. Obtener datos del usuario y del técnico
            $sqlTecnico = "SELECT u.NombreCompleto, u.CorreoElectronico, u.Telefono, u.Ciudad,
                                  t.AnosExperiencia, t.PrecioBaseVisita, t.TarifaPorHoraMax, 
                                  t.EstadoVerificacion, t.TieneUbicacionFisica, t.DireccionFisica, 
                                  t.ServiciosOfrecidos, c.Nombre AS CategoriaNombre,
                                  COALESCE(e.CalificacionPromedio, 0) AS CalificacionPromedio,
                                  COALESCE(e.TotalResenas, 0) AS TotalResenas
                           FROM Tecnicos t
                           JOIN Usuarios u ON t.UsuarioId = u.Id
                           JOIN Categorias c ON t.CategoriaId = c.Id
                           LEFT JOIN vw_EstadisticasTecnico e ON e.TecnicoId = t.Id
                           WHERE t.Id = :tecnicoId";
            
            $stmt = $this->conexion->prepare($sqlTecnico);
            $stmt->execute([':tecnicoId' => $tecnicoId]);
            $tecnico = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$tecnico) {
                throw new Exception("Técnico no encontrado.");
            }

            // 2. Obtener el catálogo de trabajos del técnico
            $sqlCatalogo = "SELECT Id, Titulo, Descripcion, Precio, UrlImagen, FechaCreacion 
                            FROM ItemsCatalogoTecnico 
                            WHERE TecnicoId = :tecnicoId 
                            ORDER BY FechaCreacion DESC";
            $stmtCat = $this->conexion->prepare($sqlCatalogo);
            $stmtCat.execute([':tecnicoId' => $tecnicoId]);
            $catalogo = $stmtCat.fetchAll(PDO::FETCH_ASSOC);

            // 3. Obtener solicitudes de servicio asignadas al técnico
            $sqlSolicitudes = "SELECT s.Id, s.TipoServicio, s.Direccion, s.DescripcionProblema, 
                                      s.Especificaciones, s.FechaProgramada, s.NivelUrgencia, 
                                      s.MetodoPago, s.CostoEstimado, s.Estado,
                                      u.NombreCompleto AS NombreCliente, u.Telefono AS TelefonoCliente
                               FROM SolicitudesServicio s
                               JOIN Clientes cl ON s.ClienteId = cl.Id
                               JOIN Usuarios u ON cl.UsuarioId = u.Id
                               WHERE s.TecnicoId = :tecnicoId
                               ORDER BY s.FechaCreacion DESC";
            $stmtSol = $this->conexion->prepare($sqlSolicitudes);
            $stmtSol->execute([':tecnicoId' => $tecnicoId]);
            $solicitudes = $stmtSol.fetchAll(PDO::FETCH_ASSOC);

            // 4. Calcular estadísticas rápidas
            $totalSolicitudes = count($solicitudes);
            $pendientes = count(array_filter($solicitudes, fn($s) => $s['Estado'] === 'Pendiente'));
            $trabajosPublicados = count($catalogo);

            return [
                "success" => true,
                "tecnico" => $tecnico,
                "catalogo" => $catalogo,
                "solicitudes" => $solicitudes,
                "estadisticas" => [
                    "totales" => $totalSolicitudes,
                    "pendientes" => $pendientes,
                    "publicados" => $trabajosPublicados,
                    "ingresosMes" => 0 // Puedes calcularlo sumando los completados si deseas
                ]
            ];

        } catch (Exception $e) {
            return ["success" => false, "message" => $e->getMessage()];
        }
    }
}

// --- API ENDPOINT ---
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    header('Content-Type: application/json');
    
    // NOTA: Para pruebas iniciales usamos el ID 1 de los datos de prueba. 
    // Luego puedes cambiarlo por $_SESSION['usuario_id'] cuando implementes el login real.
    $tecnicoId = $_GET['id'] ?? 1; 

    $controller = new TecnicoDashboardController();
    echo json_encode($controller->obtenerDatosDashboard($tecnicoId));
    exit;
}