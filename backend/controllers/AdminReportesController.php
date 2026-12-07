<?php
ob_start();

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../../middleware/guard.php';

$action = $_GET['action'] ?? '';

function fetchRowsReport($pdo, $conexion, $sql, $params = [], $types = '') {
    if (isset($pdo) && $pdo instanceof PDO) {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    }
    if (isset($conexion) && $conexion instanceof mysqli) {
        $stmt = $conexion->prepare($sql);
        if ($types !== '' && !empty($params)) {
            $stmt->bind_param($types, ...$params);
        }
        $stmt->execute();
        $res = $stmt->get_result();
        $rows = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        $stmt->close();
        return $rows;
    }
    throw new RuntimeException('Conexión de base de datos no disponible.');
}

$pdoConn = (isset($pdo) && $pdo instanceof PDO) ? $pdo : null;
$myConn  = (isset($conexion) && $conexion instanceof mysqli) ? $conexion : null;

try {
    if ($action === 'resumen' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $idAdmin = $_SESSION['usuario_id'] ?? $_SESSION['id_usuario'] ?? $_SESSION['id'] ?? null;
        $adminData = ['nombre' => 'Administrador Principal'];

        if ($idAdmin) {
            $admins = fetchRowsReport(
                $pdoConn,
                $myConn,
                "SELECT id, nombre FROM usuarios WHERE id = ? LIMIT 1",
                [$idAdmin],
                'i'
            );
            if (!empty($admins[0])) {
                $adminData = $admins[0];
            }
        }

        // 1. Solicitudes por estado operativo (ajusta tabla/columna según tu BD)
        $solicitudesRows = fetchRowsReport(
            $pdoConn,
            $myConn,
            "SELECT estado, COUNT(*) AS total FROM solicitudes_cotizacion GROUP BY estado"
        );

        $completadas = 0;
        $enCurso = 0;
        $canceladas = 0;

        foreach ($solicitudesRows as $row) {
            $estado = strtolower(trim($row['estado'] ?? ''));
            $cant = (int) ($row['total'] ?? 0);

            if (strpos($estado, 'complet') !== false || strpos($estado, 'finaliz') !== false) {
                $completadas += $cant;
            } elseif (strpos($estado, 'cancel') !== false || strpos($estado, 'rechaz') !== false) {
                $canceladas += $cant;
            } else {
                $enCurso += $cant;
            }
        }

        // 2. Técnicos por estado de validación (ajusta tabla/columna según tu BD)
        $tecnicosRows = fetchRowsReport(
            $pdoConn,
            $myConn,
            "SELECT estado_validacion AS estado, COUNT(*) AS total FROM tecnicos GROUP BY estado_validacion"
        );

        $aprobados = 0;
        $pendientes = 0;
        $suspendidos = 0;

        foreach ($tecnicosRows as $row) {
            $estado = strtolower(trim($row['estado'] ?? ''));
            $cant = (int) ($row['total'] ?? 0);

            if (strpos($estado, 'aprob') !== false || strpos($estado, 'verific') !== false) {
                $aprobados += $cant;
            } elseif (strpos($estado, 'suspend') !== false || strpos($estado, 'inactiv') !== false) {
                $suspendidos += $cant;
            } else {
                $pendientes += $cant;
            }
        }

        ob_clean();
        echo json_encode([
            'ok' => true,
            'admin' => $adminData,
            'operativo' => [
                'completadas' => $completadas,
                'en_curso'    => $enCurso,
                'canceladas'  => $canceladas
            ],
            'ecosistema' => [
                'aprobados'   => $aprobados,
                'pendientes'  => $pendientes,
                'suspendidos' => $suspendidos
            ]
        ]);
        exit;
    }

    http_response_code(404);
    ob_clean();
    echo json_encode([
        'ok' => false,
        'mensaje' => 'Acción no válida.'
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    ob_clean();
    echo json_encode([
        'ok' => false,
        'mensaje' => 'Error al consultar los datos de reportes.'
    ]);
}