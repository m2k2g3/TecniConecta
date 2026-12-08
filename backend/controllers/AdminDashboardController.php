<?php
// backend/controllers/AdminDashboardController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

const MESES_ES = [
    1  => 'Ene', 2  => 'Feb', 3  => 'Mar', 4  => 'Abr',
    5  => 'May', 6  => 'Jun', 7  => 'Jul', 8  => 'Ago',
    9  => 'Sep', 10 => 'Oct', 11 => 'Nov', 12 => 'Dic',
];

function obtenerDashboardAdmin(PDO $pdo, array $adminSesion): array {
    // 1. Indicadores globales en tiempo real desde MySQL (proyecto_1)
    $sqlKpis = "SELECT
                    (SELECT COUNT(*) FROM Usuarios) AS usuarios_registrados,
                    (SELECT COUNT(*) FROM Usuarios WHERE Rol = 'Cliente') AS clientes_registrados,
                    (SELECT COUNT(*) FROM Usuarios WHERE EstaActivo = 1) AS usuarios_activos,
                    (SELECT COUNT(*) FROM Tecnicos t
                        INNER JOIN Usuarios u ON u.Id = t.UsuarioId
                        WHERE t.EstadoVerificacion = 'Verificado' AND u.EstaActivo = 1) AS tecnicos_activos,
                    (SELECT COUNT(*) FROM Tecnicos) AS tecnicos_totales,
                    (SELECT COUNT(*) FROM Tecnicos WHERE EstadoVerificacion = 'Rechazado') AS tecnicos_rechazados,
                    (SELECT COUNT(*) FROM Tecnicos t
                        INNER JOIN Usuarios u ON u.Id = t.UsuarioId
                        WHERE t.EstadoVerificacion = 'Pendiente' AND u.EstaActivo = 1) AS validaciones_pendientes,
                    (SELECT COUNT(*) FROM SolicitudesServicio) AS solicitudes_totales,
                    (SELECT COUNT(*) FROM SolicitudesServicio WHERE Estado = 'Completado') AS solicitudes_completadas,
                    (SELECT COUNT(*) FROM SolicitudesServicio WHERE Estado = 'Cancelado') AS solicitudes_canceladas,
                    (SELECT COUNT(*) FROM SolicitudesServicio WHERE Estado NOT IN ('Completado', 'Cancelado')) AS solicitudes_activas,
                    (SELECT COALESCE(SUM(CostoEstimado), 0) FROM SolicitudesServicio WHERE Estado = 'Completado') AS volumen_completado_cop";
    $kpisRaw = $pdo->query($sqlKpis)->fetch(PDO::FETCH_ASSOC) ?: [];

    $kpis = [
        'usuarios_registrados'   => (int)($kpisRaw['usuarios_registrados'] ?? 0),
        'clientes_registrados'   => (int)($kpisRaw['clientes_registrados'] ?? 0),
        'usuarios_activos'       => (int)($kpisRaw['usuarios_activos'] ?? 0),
        'tecnicos_activos'       => (int)($kpisRaw['tecnicos_activos'] ?? 0),
        'tecnicos_totales'       => (int)($kpisRaw['tecnicos_totales'] ?? 0),
        'tecnicos_rechazados'    => (int)($kpisRaw['tecnicos_rechazados'] ?? 0),
        'validaciones_pendientes'=> (int)($kpisRaw['validaciones_pendientes'] ?? 0),
        'solicitudes_totales'    => (int)($kpisRaw['solicitudes_totales'] ?? 0),
        'solicitudes_completadas'=> (int)($kpisRaw['solicitudes_completadas'] ?? 0),
        'solicitudes_canceladas' => (int)($kpisRaw['solicitudes_canceladas'] ?? 0),
        'solicitudes_activas'    => (int)($kpisRaw['solicitudes_activas'] ?? 0),
        'volumen_completado_cop' => (float)($kpisRaw['volumen_completado_cop'] ?? 0),
    ];

    // 2. Técnicos pendientes de aprobación (para alerta destacada)
    $sqlPendientes = "SELECT t.Id AS id,
                             u.NombreCompleto AS nombre,
                             u.CorreoElectronico AS correo,
                             u.Ciudad AS ciudad,
                             COALESCE(c.Nombre, 'Sin categoría') AS categoria,
                             t.AnosExperiencia AS anos_experiencia,
                             u.FechaCreacion AS fecha_registro,
                             (t.UrlDocumentoVerificacion IS NOT NULL AND t.UrlDocumentoVerificacion <> '') AS tiene_documento
                      FROM Tecnicos t
                      INNER JOIN Usuarios u ON u.Id = t.UsuarioId
                      LEFT JOIN Categorias c ON c.Id = t.CategoriaId
                      WHERE t.EstadoVerificacion = 'Pendiente' AND u.EstaActivo = 1
                      ORDER BY t.Id ASC
                      LIMIT 10";
    $pendientesRows = $pdo->query($sqlPendientes)->fetchAll(PDO::FETCH_ASSOC) ?: [];
    $tecnicosPendientes = array_map(static fn($r) => [
        'id'               => (int)$r['id'],
        'nombre'           => $r['nombre'],
        'correo'           => $r['correo'],
        'ciudad'           => $r['ciudad'] ?? 'No registrada',
        'categoria'        => $r['categoria'],
        'anos_experiencia' => (int)$r['anos_experiencia'],
        'fecha_registro'   => $r['fecha_registro'],
        'tiene_documento'  => (bool)$r['tiene_documento'],
    ], $pendientesRows);

    // 3. Gráfica 1: Servicios por categoría
    $sqlCategorias = "SELECT c.Id AS id,
                             c.Nombre AS nombre,
                             COUNT(s.Id) AS total_solicitudes,
                             SUM(CASE WHEN s.Estado = 'Completado' THEN 1 ELSE 0 END) AS completadas,
                             (SELECT COUNT(*)
                              FROM Tecnicos t
                              INNER JOIN Usuarios u ON u.Id = t.UsuarioId
                              WHERE t.CategoriaId = c.Id
                                AND t.EstadoVerificacion = 'Verificado'
                                AND u.EstaActivo = 1) AS tecnicos_activos
                      FROM Categorias c
                      LEFT JOIN SolicitudesServicio s ON s.CategoriaId = c.Id
                      GROUP BY c.Id, c.Nombre
                      ORDER BY total_solicitudes DESC, tecnicos_activos DESC, c.Nombre ASC";
    $catRows = $pdo->query($sqlCategorias)->fetchAll(PDO::FETCH_ASSOC) ?: [];
    $serviciosPorCategoria = array_map(static fn($c) => [
        'id'                => (int)$c['id'],
        'nombre'            => $c['nombre'],
        'total_solicitudes' => (int)$c['total_solicitudes'],
        'completadas'       => (int)$c['completadas'],
        'tecnicos_activos'  => (int)$c['tecnicos_activos'],
    ], $catRows);

    // 4. Gráfica 2: Solicitudes mensuales (ventana móvil de los últimos 6 meses)
    $sqlMensuales = "SELECT DATE_FORMAT(FechaCreacion, '%Y-%m') AS ym,
                            COUNT(*) AS total,
                            SUM(CASE WHEN Estado = 'Completado' THEN 1 ELSE 0 END) AS completadas
                     FROM SolicitudesServicio
                     WHERE FechaCreacion >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), '%Y-%m-01')
                     GROUP BY DATE_FORMAT(FechaCreacion, '%Y-%m')
                     ORDER BY ym ASC";
    $mensualesRows = $pdo->query($sqlMensuales)->fetchAll(PDO::FETCH_ASSOC) ?: [];
    $porMes = [];
    foreach ($mensualesRows as $m) {
        $porMes[$m['ym']] = [
            'total'       => (int)$m['total'],
            'completadas' => (int)$m['completadas'],
        ];
    }

    $mesBaseStr = (string)$pdo->query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-01')")->fetchColumn();
    $mesBase = new DateTimeImmutable($mesBaseStr);
    $solicitudesMensuales = [];
    for ($i = 5; $i >= 0; $i--) {
        $dt = $mesBase->modify("-{$i} months");
        $ym = $dt->format('Y-m');
        $numMes = (int)$dt->format('n');
        $etiqueta = (MESES_ES[$numMes] ?? $dt->format('M')) . ' ' . $dt->format('Y');
        $solicitudesMensuales[] = [
            'ym'          => $ym,
            'etiqueta'    => $etiqueta,
            'total'       => $porMes[$ym]['total'] ?? 0,
            'completadas' => $porMes[$ym]['completadas'] ?? 0,
        ];
    }

    // 5. Solicitudes recientes para auditoría rápida
    $sqlRecientes = "SELECT s.Id AS id,
                            uCli.NombreCompleto AS cliente,
                            COALESCE(uTec.NombreCompleto, 'Por asignar') AS tecnico,
                            c.Nombre AS categoria,
                            s.TipoServicio AS modalidad,
                            s.CostoEstimado AS costo,
                            s.Estado AS estado,
                            s.FechaCreacion AS fecha
                     FROM SolicitudesServicio s
                     INNER JOIN Clientes cl ON cl.Id = s.ClienteId
                     INNER JOIN Usuarios uCli ON uCli.Id = cl.UsuarioId
                     INNER JOIN Categorias c ON c.Id = s.CategoriaId
                     LEFT JOIN Tecnicos t ON t.Id = s.TecnicoId
                     LEFT JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                     ORDER BY s.FechaCreacion DESC, s.Id DESC
                     LIMIT 6";
    $recRows = $pdo->query($sqlRecientes)->fetchAll(PDO::FETCH_ASSOC) ?: [];
    $solicitudesRecientes = array_map(static fn($r) => [
        'id'        => (int)$r['id'],
        'cliente'   => $r['cliente'],
        'tecnico'   => $r['tecnico'],
        'categoria' => $r['categoria'],
        'modalidad' => $r['modalidad'],
        'costo'     => $r['costo'] !== null ? (float)$r['costo'] : 0.0,
        'estado'    => $r['estado'],
        'fecha'     => $r['fecha'],
    ], $recRows);

    $actualizadoEn = (string)$pdo->query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')")->fetchColumn();

    return [
        'ok'                      => true,
        'admin'                   => [
            'id'     => (int)$adminSesion['id'],
            'nombre' => $adminSesion['nombre'],
            'email'  => $adminSesion['email'],
            'rol'    => $adminSesion['rol'],
        ],
        'kpis'                    => $kpis,
        'tecnicos_pendientes'     => $tecnicosPendientes,
        'servicios_por_categoria' => $serviciosPorCategoria,
        'solicitudes_mensuales'   => $solicitudesMensuales,
        'solicitudes_recientes'   => $solicitudesRecientes,
        'actualizado_en'          => $actualizadoEn,
    ];
}

// Exige sesión autenticada y rol estrictamente 'admin'
$adminSesion = exigirRol(['admin']);

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    responderJson(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$action = $_GET['action'] ?? $_GET['accion'] ?? 'resumen';
if ($action !== 'resumen') {
    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
}

try {
    $pdo = obtenerConexion();
    responderJson(obtenerDashboardAdmin($pdo, $adminSesion));
} catch (Throwable $e) {
    responderJson([
        'ok'      => false,
        'mensaje' => 'Error al consultar las métricas del panel administrativo.',
    ], 500);
}
