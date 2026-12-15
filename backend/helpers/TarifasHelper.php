<?php
// backend/helpers/TarifasHelper.php
//
// Como NO se modifica la base de datos, la tarifa por hora mínima se guarda
// al inicio de la columna NotasExpectativaPago con el formato:  [[MIN=30000.00]]texto de las notas
// Estas funciones esconden ese detalle: el resto del sistema solo ve "min" y "notas" por separado.

const NOTAS_MAX_CARACTERES = 470; // la columna es varchar(500); se reservan ~30 para el prefijo

function codificarNotas(?float $tarifaMin, string $notas): string {
    $prefijo = $tarifaMin !== null
        ? '[[MIN=' . number_format($tarifaMin, 2, '.', '') . ']]'
        : '';
    return $prefijo . $notas;
}

/**
 * @return array{0: ?float, 1: string} [tarifaMin, notasLimpias]
 */
function decodificarNotas(?string $crudo): array {
    $crudo = (string)$crudo;
    if (preg_match('/^\[\[MIN=(\d+(?:\.\d+)?)\]\]/', $crudo, $m)) {
        return [(float)$m[1], substr($crudo, strlen($m[0]))];
    }
    return [null, $crudo];
}

function normalizarMontoOpcional($valor, string $nombreCampo): ?float {
    if ($valor === null || $valor === '') {
        return null;
    }
    if (!is_numeric($valor)) {
        throw new Exception("{$nombreCampo} debe ser un valor numérico válido.");
    }
    $num = (float)$valor;
    if (!is_finite($num) || $num < 0) {
        throw new Exception("{$nombreCampo} en COP no puede ser negativa.");
    }
    return $num > 0 ? round($num, 2) : null;
}

function validarYNormalizarTarifasYCondiciones(array $datos): array {
    $rawBase = $datos['precioBase'] ?? ($datos['precio_base'] ?? 0);
    if ($rawBase === '' || $rawBase === null) {
        $precioBase = 0.0;
    } elseif (!is_numeric($rawBase)) {
        throw new Exception("La tarifa base de visita debe ser un valor numérico válido.");
    } else {
        $precioBase = (float)$rawBase;
        if (!is_finite($precioBase) || $precioBase < 0) {
            throw new Exception("La tarifa base de visita en COP no puede ser negativa.");
        }
        $precioBase = round($precioBase, 2);
    }

    $tarifaHoraMin = normalizarMontoOpcional(
        $datos['tarifaHoraMin'] ?? ($datos['tarifa_hora_min'] ?? null),
        'La tarifa horaria mínima'
    );
    $tarifaHoraMax = normalizarMontoOpcional(
        $datos['tarifaHoraMax'] ?? ($datos['tarifa_hora_max'] ?? ($datos['tarifaHora'] ?? null)),
        'La tarifa horaria máxima'
    );

    if ($tarifaHoraMin !== null && $tarifaHoraMax !== null && $tarifaHoraMin > $tarifaHoraMax) {
        throw new Exception("La tarifa horaria mínima no puede ser mayor que la tarifa horaria máxima.");
    }

    $tieneUbicacion = !empty($datos['tieneUbicacion']) || !empty($datos['tiene_ubicacion_fisica']) ? 1 : 0;
    $direccionFisica = trim((string)($datos['direccionFisica'] ?? ($datos['direccion_fisica'] ?? '')));

    if ($tieneUbicacion === 1 && $direccionFisica === '') {
        throw new Exception("Ingresa la dirección comercial de tu taller si indicas que dispones de taller físico.");
    }
    if (mb_strlen($direccionFisica, 'UTF-8') > 250) {
        throw new Exception("La dirección comercial del taller no puede superar los 250 caracteres.");
    }

    $notasLimpias = trim((string)($datos['notasPago'] ?? ($datos['notas_pago'] ?? '')));
    if (mb_strlen($notasLimpias, 'UTF-8') > NOTAS_MAX_CARACTERES) {
        throw new Exception("Las notas y condiciones de cobro no pueden exceder " . NOTAS_MAX_CARACTERES . " caracteres.");
    }

    $notasCodificadas = codificarNotas($tarifaHoraMin, $notasLimpias);

    return [
        'precioBase'       => $precioBase,
        'tarifaHoraMin'    => $tarifaHoraMin,
        'tarifaHoraMax'    => $tarifaHoraMax,
        'tieneUbicacion'   => $tieneUbicacion,
        'direccionFisica'  => ($tieneUbicacion === 1 && $direccionFisica !== '') ? $direccionFisica : null,
        'notasLimpias'     => $notasLimpias,
        'notasCodificadas' => $notasCodificadas !== '' ? $notasCodificadas : null,
    ];
}

function formatearTarifaHoraRango(?float $min, ?float $max): string {
    $fmtMin = ($min !== null && $min > 0) ? '$' . number_format($min, 0, ',', '.') : null;
    $fmtMax = ($max !== null && $max > 0) ? '$' . number_format($max, 0, ',', '.') : null;

    if ($fmtMin && $fmtMax) {
        return "{$fmtMin} - {$fmtMax} COP / hr";
    }
    if ($fmtMin) {
        return "Desde {$fmtMin} COP / hr";
    }
    if ($fmtMax) {
        return "Hasta {$fmtMax} COP / hr";
    }
    return 'Por acordar';
}

function formatearResumenTarifasPublico(array $row): array {
    $precioBase = (float)($row['PrecioBaseVisita'] ?? 0);
    $tarifaMaxRaw = $row['TarifaPorHoraMax'] ?? null;
    $tarifaMax = ($tarifaMaxRaw !== null && (float)$tarifaMaxRaw > 0) ? (float)$tarifaMaxRaw : null;
    [$tarifaMin, $notasLimpias] = decodificarNotas($row['NotasExpectativaPago'] ?? '');

    $tieneFisico = !empty($row['TieneUbicacionFisica']) && (int)$row['TieneUbicacionFisica'] === 1;
    $direccionFisica = trim((string)($row['DireccionFisica'] ?? ''));

    $tallerTexto = ($tieneFisico && $direccionFisica !== '')
        ? 'Taller Físico: ' . $direccionFisica
        : ($tieneFisico ? 'Taller Físico Disponible' : 'Atención a domicilio');

    return [
        'precio_base_visita'     => $precioBase,
        'tarifa_visita'          => '$' . number_format($precioBase, 0, ',', '.') . ' COP',
        'tarifa_hora_min'        => $tarifaMin,
        'tarifa_hora_max'        => $tarifaMax,
        'tarifa_hora_rango'      => formatearTarifaHoraRango($tarifaMin, $tarifaMax),
        'tiene_ubicacion_fisica' => $tieneFisico ? 1 : 0,
        'direccion_fisica'       => $direccionFisica !== '' ? $direccionFisica : null,
        'taller'                 => $tallerTexto,
        'notas_cobro'            => trim($notasLimpias),
    ];
}