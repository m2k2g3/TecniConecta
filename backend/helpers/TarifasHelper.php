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