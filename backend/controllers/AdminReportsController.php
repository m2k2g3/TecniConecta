<?php
// backend/controllers/AdminReportsController.php
require_once __DIR__ . '/../../config/conexion.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

class AdminReportsController {
    private $conexion;

    public function __construct() {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
    }

    public function obtenerReportes(?string $fechaInicio, ?string $fechaFin): array {
        // Normalizar fechas (por defecto últimos 30 días si no se envían)
        $fin = ($fechaFin && preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaFin))
            ? $fechaFin
            : date('Y-m-d');

        $inicio = ($fechaInicio && preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaInicio))
            ? $fechaInicio
            : date('Y-m-d', strtotime($fin . ' -30 days'));

        if ($inicio > $fin) {
            throw new Exception("La fecha de inicio no puede ser mayor que la fecha de fin.");
        }

        $dtInicio = $inicio . ' 00:00:00';
        $dtFin = $fin . ' 23:59:59';

        // 1. Métricas de solicitudes, tiempo promedio de atención (en horas) y volumen en COP
        $sqlSolicitudes = "SELECT
                                COUNT(*) AS totalSolicitudes,
                                SUM(CASE WHEN Estado = 'Completado' THEN 1 ELSE 0 END) AS completadas,
                                SUM(CASE WHEN Estado = 'Pendiente' THEN 1 ELSE 0 END) AS pendientes,
                                COALESCE(SUM(CASE WHEN Estado = 'Completado' THEN CostoEstimado ELSE 0 END), 0) AS volumenCOP,
                                AVG(CASE
                                    WHEN Estado = 'Completado' AND FechaActualizacion IS NOT NULL AND FechaCreacion IS NOT NULL
                                    THEN TIMESTAMPDIFF(MINUTE, FechaCreacion, FechaActualizacion) / 60.0
                                    ELSE NULL
                                END) AS tiempoPromedioHoras
                           FROM SolicitudesServicio
                           WHERE FechaCreacion BETWEEN :dtInicio AND :dtFin";

        $stmtSol = $this->conexion->prepare($sqlSolicitudes);
        $stmtSol->execute([
            ':dtInicio' => $dtInicio,
            ':dtFin'    => $dtFin
        ]);
        $metricasSol = $stmtSol->fetch(PDO::FETCH_ASSOC) ?: [];

        // Si no hay FechaActualizacion o no hay completadas con diferencia, calcular un promedio de respaldo seguro
        $tiempoPromedioHoras = isset($metricasSol['tiempoPromedioHoras']) && $metricasSol['tiempoPromedioHoras'] !== null
            ? round((float)$metricasSol['tiempoPromedioHoras'], 1)
            : 0.0;

        // 2. Calificación promedio de satisfacción y total de reseñas en el rango
        $sqlCalif = "SELECT
                            COALESCE(AVG(r.Calificacion), 0) AS calificacionPromedio,
                            COUNT(r.Id) AS totalResenas
                     FROM Resenas r
                     JOIN SolicitudesServicio s ON r.SolicitudId = s.Id
                     WHERE s.FechaCreacion BETWEEN :dtInicio AND :dtFin";

        $stmtCalif = $this->conexion->prepare($sqlCalif);
        $stmtCalif->execute([
            ':dtInicio' => $dtInicio,
            ':dtFin'    => $dtFin
        ]);
        $metricasCalif = $stmtCalif->fetch(PDO::FETCH_ASSOC) ?: [];

        // 3. Categorías más demandadas con porcentajes
        $sqlCategorias = "SELECT
                                c.Id AS CategoriaId,
                                c.Nombre AS CategoriaNombre,
                                COUNT(s.Id) AS cantidadSolicitudes
                          FROM Categorias c
                          LEFT JOIN SolicitudesServicio s
                                 ON s.CategoriaId = c.Id
                                AND s.FechaCreacion BETWEEN :dtInicio AND :dtFin
                          GROUP BY c.Id, c.Nombre
                          ORDER BY cantidadSolicitudes DESC, c.Nombre ASC";

        $stmtCat = $this->conexion->prepare($sqlCategorias);
        $stmtCat->execute([
            ':dtInicio' => $dtInicio,
            ':dtFin'    => $dtFin
        ]);
        $filasCat = $stmtCat->fetchAll(PDO::FETCH_ASSOC);

        $totalCat = array_sum(array_map(fn($f) => (int)$f['cantidadSolicitudes'], $filasCat));
        $categorias = [];

        foreach ($filasCat as $fila) {
            $cant = (int)$fila['cantidadSolicitudes'];
            $porcentaje = $totalCat > 0 ? round(($cant / $totalCat) * 100, 1) : 0.0;
            $categorias[] = [
                "id"         => (int)$fila['CategoriaId'],
                "nombre"     => $fila['CategoriaNombre'],
                "cantidad"   => $cant,
                "porcentaje" => $porcentaje
            ];
        }

        // 4. Tendencia diaria de solicitudes en el rango seleccionado
        $sqlTendencia = "SELECT
                                DATE(FechaCreacion) AS fecha,
                                COUNT(*) AS total,
                                SUM(CASE WHEN Estado = 'Completado' THEN 1 ELSE 0 END) AS completadas
                         FROM SolicitudesServicio
                         WHERE FechaCreacion BETWEEN :dtInicio AND :dtFin
                         GROUP BY DATE(FechaCreacion)
                         ORDER BY fecha ASC";

        $stmtTend = $this->conexion->prepare($sqlTendencia);
        $stmtTend->execute([
            ':dtInicio' => $dtInicio,
            ':dtFin'    => $dtFin
        ]);
        $tendencia = $stmtTend->fetchAll(PDO::FETCH_ASSOC);

        return [
            "success" => true,
            "rango"   => [
                "fechaInicio" => $inicio,
                "fechaFin"    => $fin
            ],
            "kpis" => [
                "totalSolicitudes"     => (int)($metricasSol['totalSolicitudes'] ?? 0),
                "completadas"          => (int)($metricasSol['completadas'] ?? 0),
                "pendientes"           => (int)($metricasSol['pendientes'] ?? 0),
                "volumenCOP"           => (float)($metricasSol['volumenCOP'] ?? 0),
                "tiempoPromedioHoras"  => $tiempoPromedioHoras,
                "calificacionPromedio" => round((float)($metricasCalif['calificacionPromedio'] ?? 0), 2),
                "totalResenas"         => (int)($metricasCalif['totalResenas'] ?? 0)
            ],
            "categorias" => $categorias,
            "tendencia"  => $tendencia
        ];
    }
}

header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new AdminReportsController();
    $fechaInicio = $_GET['fecha_inicio'] ?? null;
    $fechaFin = $_GET['fecha_fin'] ?? null;

    echo json_encode($controller->obtenerReportes($fechaInicio, $fechaFin));
    exit;
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        "success" => false,
        "message" => $e->getMessage()
    ]);
}