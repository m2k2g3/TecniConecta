<?php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';

$action = $_GET['action'] ?? '';

if ($action !== 'resumen' || $_SERVER['REQUEST_METHOD'] !== 'GET') {
    responderJson(['ok' => false, 'mensaje' => 'Acción no válida.'], 404);
}

$admin = exigirRol(['admin']);

try {
    $pdo = obtenerConexion();

    $solicitudes = $pdo->query(
        "SELECT Estado, COUNT(*) AS total
         FROM SolicitudesServicio
         GROUP BY Estado"
    )->fetchAll(PDO::FETCH_ASSOC);

    $completadas = 0;
    $enCurso = 0;
    $canceladas = 0;

    foreach ($solicitudes as $row) {
        $estado = strtolower(trim((string)($row['Estado'] ?? '')));
        $cantidad = (int)($row['total'] ?? 0);

        if ($estado === 'completado') {
            $completadas += $cantidad;
        } elseif ($estado === 'cancelado') {
            $canceladas += $cantidad;
        } else {
            $enCurso += $cantidad;
        }
    }

    $tecnicos = $pdo->query(
        "SELECT EstadoVerificacion AS estado, COUNT(*) AS total
         FROM Tecnicos
         GROUP BY EstadoVerificacion"
    )->fetchAll(PDO::FETCH_ASSOC);

    $aprobados = 0;
    $pendientes = 0;
    $suspendidos = 0;

    foreach ($tecnicos as $row) {
        $estado = strtolower(trim((string)($row['estado'] ?? '')));
        $cantidad = (int)($row['total'] ?? 0);

        if ($estado === 'verificado') {
            $aprobados += $cantidad;
        } elseif ($estado === 'rechazado') {
            $suspendidos += $cantidad;
        } else {
            $pendientes += $cantidad;
        }
    }

    responderJson([
        'ok' => true,
        'admin' => [
            'id' => (int)$admin['id'],
            'nombre' => $admin['nombre'],
            'email' => $admin['email'],
            'rol' => $admin['rol']
        ],
        'operativo' => [
            'completadas' => $completadas,
            'en_curso' => $enCurso,
            'canceladas' => $canceladas
        ],
        'ecosistema' => [
            'aprobados' => $aprobados,
            'pendientes' => $pendientes,
            'suspendidos' => $suspendidos
        ]
    ]);
} catch (Throwable $e) {
    responderJson([
        'ok' => false,
        'mensaje' => 'Error al consultar los datos de reportes.'
    ], 500);
}