<?php
// backend/controllers/TecnicoDashboardController.php
require_once __DIR__ . '/../middleware/guard.php';
require_once __DIR__ . '/../../config/conexion.php';
require_once __DIR__ . '/../helpers/TarifasHelper.php';

class TecnicoDashboardController {
    private $conexion;
    private static bool $esquemaVerificado = false;

    // Secuencia válida de avance operativo:
    // Cotizado (o Aceptado por cliente) -> En Camino -> En Domicilio -> Completado
    private const TRANSICIONES_AVANCE = [
        'Cotizado'     => ['siguiente' => 'En Camino',    'etiqueta' => 'En Camino'],
        'Aceptado'     => ['siguiente' => 'En Camino',    'etiqueta' => 'En Camino'],
        'En Camino'    => ['siguiente' => 'En Domicilio', 'etiqueta' => 'En Domicilio'],
        'En Domicilio' => ['siguiente' => 'Completado',   'etiqueta' => 'Completado'],
        'EnProceso'    => ['siguiente' => 'Completado',   'etiqueta' => 'Completado'],
        'Completado'   => ['siguiente' => null,           'etiqueta' => null],
        'Cancelado'    => ['siguiente' => null,           'etiqueta' => null],
    ];

    public function __construct() {
        iniciarSesionSegura();
        $this->conexion = obtenerConexion();
        $this->asegurarEsquemaEstadosYCompletedAt();
    }

    /**
     * Garantiza de forma idempotente la columna CompletedAt, los estados del flujo
     * secuencial en SolicitudesServicio y las tablas auxiliares de historial y chat.
     */
    private function asegurarEsquemaEstadosYCompletedAt(): void {
        if (self::$esquemaVerificado) {
            return;
        }
        self::$esquemaVerificado = true;

        try {
            $stCol = $this->conexion->query(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE()
                   AND LOWER(TABLE_NAME) = 'solicitudesservicio'
                   AND LOWER(COLUMN_NAME) = 'completedat'"
            );
            if ($stCol && (int)$stCol->fetchColumn() === 0) {
                $this->conexion->exec(
                    "ALTER TABLE SolicitudesServicio ADD COLUMN CompletedAt DATETIME NULL AFTER FechaCreacion"
                );
            }

            $stChk = $this->conexion->query(
                "SELECT tc.CONSTRAINT_NAME, cc.CHECK_CLAUSE
                 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
                 INNER JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS cc
                     ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
                    AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
                 WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
                   AND LOWER(tc.TABLE_NAME) = 'solicitudesservicio'
                   AND tc.CONSTRAINT_TYPE = 'CHECK'"
            );
            $checks = $stChk ? $stChk->fetchAll(PDO::FETCH_ASSOC) : [];

            foreach ($checks as $chk) {
                $clause = (string)($chk['CHECK_CLAUSE'] ?? '');
                $name = (string)($chk['CONSTRAINT_NAME'] ?? '');
                if (
                    stripos($clause, 'Estado') !== false &&
                    (
                        stripos($clause, 'Cotizado') === false ||
                        stripos($clause, 'En Camino') === false ||
                        stripos($clause, 'En Domicilio') === false
                    ) &&
                    preg_match('/^[A-Za-z0-9_]+$/', $name)
                ) {
                    $this->conexion->exec("ALTER TABLE SolicitudesServicio DROP CHECK `{$name}`");
                    $this->conexion->exec(
                        "ALTER TABLE SolicitudesServicio ADD CONSTRAINT `{$name}`
                         CHECK (Estado IN ('Pendiente','Cotizado','Aceptado','En Camino','En Domicilio','EnProceso','Completado','Cancelado'))"
                    );
                }
            }

            $this->conexion->exec(
                "CREATE TABLE IF NOT EXISTS HistorialSolicitudes (
                    Id                  INT AUTO_INCREMENT PRIMARY KEY,
                    SolicitudServicioId INT NOT NULL,
                    UsuarioId           INT NOT NULL,
                    RolUsuario          VARCHAR(20) NOT NULL DEFAULT 'tecnico',
                    Accion              VARCHAR(80) NOT NULL,
                    EstadoAnterior      VARCHAR(30) NULL,
                    EstadoNuevo         VARCHAR(30) NOT NULL,
                    Detalle             VARCHAR(500) NULL,
                    FechaRegistro       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_historial_solicitud (SolicitudServicioId, FechaRegistro)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );

            $this->conexion->exec(
                "CREATE TABLE IF NOT EXISTS MensajesSolicitud (
                    Id INT AUTO_INCREMENT PRIMARY KEY,
                    SolicitudId INT NOT NULL,
                    RemitenteUsuarioId INT NOT NULL,
                    RemitenteRol VARCHAR(20) NOT NULL,
                    Contenido TEXT NOT NULL,
                    FechaEnvio DATETIME DEFAULT CURRENT_TIMESTAMP,
                    Leido TINYINT(1) NOT NULL DEFAULT 0,
                    INDEX idx_solicitud (SolicitudId)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );
        } catch (Throwable $e) {
            // No bloquear la carga si el motor o usuario de BD tiene restricciones DDL
        }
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

        $sql = "SELECT t.Id
                FROM Tecnicos t
                JOIN Usuarios u ON u.Id = t.UsuarioId
                WHERE t.UsuarioId = :usuarioId AND u.EstaActivo = 1
                LIMIT 1";
        $stmt = $this->conexion->prepare($sql);
        $stmt->execute([':usuarioId' => $usuarioSesionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            throw new Exception("Perfil de técnico no encontrado o inactivo para el usuario en sesión.");
        }

        return (int)$row['Id'];
    }

    private function anexarHitoEspecificaciones(?string $specsActuales, string $hito): string {
        $actual = trim((string)($specsActuales ?? ''));
        $nuevo = $actual !== '' ? ($actual . ' | ' . $hito) : $hito;

        if (mb_strlen($nuevo, 'UTF-8') <= 1000) {
            return $nuevo;
        }

        $prefijoMax = 1000 - mb_strlen(' | ' . $hito, 'UTF-8');
        if ($prefijoMax > 20) {
            return mb_substr($actual, 0, $prefijoMax - 3, 'UTF-8') . '... | ' . $hito;
        }

        return mb_substr($hito, 0, 1000, 'UTF-8');
    }

    private function calcularEstadisticasDesdeSolicitudes(array $solicitudes, int $publicados): array {
        $cotizacionesPendientes = 0;
        $serviciosActivos = 0;
        $trabajosEnEjecucion = 0;
        $completados = 0;
        $ingresosMes = 0.0;

        foreach ($solicitudes as $sol) {
            $estadoActual = trim((string)($sol['Estado'] ?? 'Pendiente'));
            $sinCotizacion = ($sol['CostoEstimado'] === null || (float)$sol['CostoEstimado'] <= 0);

            if ($estadoActual !== 'Cancelado' && $estadoActual !== 'Completado' && ($estadoActual === 'Pendiente' || $sinCotizacion)) {
                $cotizacionesPendientes++;
            }

            if ($estadoActual !== 'Cancelado' && $estadoActual !== 'Completado') {
                $serviciosActivos++;
            }

            if (in_array($estadoActual, ['Cotizado', 'Aceptado', 'En Camino', 'En Domicilio', 'EnProceso'], true)) {
                $trabajosEnEjecucion++;
            }

            if ($estadoActual === 'Completado') {
                $completados++;
                if ($sol['CostoEstimado'] !== null) {
                    $ingresosMes += (float)$sol['CostoEstimado'];
                }
            }
        }

        return [
            "totales"                => count($solicitudes),
            "cotizacionesPendientes" => $cotizacionesPendientes,
            "serviciosActivos"       => $serviciosActivos,
            "trabajosEnEjecucion"    => $trabajosEnEjecucion,
            "completados"            => $completados,
            "publicados"             => $publicados,
            "ingresosMes"            => $ingresosMes,
        ];
    }

    private function obtenerEstadisticasTecnico(int $tecnicoId): array {
        $stSol = $this->conexion->prepare(
            "SELECT Estado, CostoEstimado FROM SolicitudesServicio WHERE TecnicoId = :tecnicoId"
        );
        $stSol->execute([':tecnicoId' => $tecnicoId]);
        $rows = $stSol->fetchAll(PDO::FETCH_ASSOC);

        $stCat = $this->conexion->prepare(
            "SELECT COUNT(*) FROM ItemsCatalogoTecnico WHERE TecnicoId = :tecnicoId"
        );
        $stCat->execute([':tecnicoId' => $tecnicoId]);
        $publicados = (int)$stCat->fetchColumn();

        return $this->calcularEstadisticasDesdeSolicitudes($rows, $publicados);
    }

    private function registrarNotificacionYSeguimientoCliente(
        array $orden,
        int $solicitudId,
        string $estadoAnterior,
        string $estadoNuevo,
        string $accion,
        string $tituloNotif,
        string $mensajeNotif,
        string $mensajeChat,
        string $fechaRegistro
    ): bool {
        $clienteUsuarioId = (int)($orden['ClienteUsuarioId'] ?? 0);
        $tecnicoUsuarioId = (int)($orden['TecnicoUsuarioId'] ?? 0);

        if ($clienteUsuarioId <= 0) {
            return false;
        }

        $stNotif = $this->conexion->prepare(
            "INSERT INTO Notificaciones (UsuarioId, SolicitudServicioId, Titulo, Mensaje, Leido, FechaCreacion)
             VALUES (:usuarioId, :solicitudId, :titulo, :mensaje, 0, :fecha)"
        );
        $stNotif->execute([
            ':usuarioId'   => $clienteUsuarioId,
            ':solicitudId' => $solicitudId,
            ':titulo'      => mb_substr($tituloNotif, 0, 150, 'UTF-8'),
            ':mensaje'     => mb_substr($mensajeNotif, 0, 500, 'UTF-8'),
            ':fecha'       => $fechaRegistro,
        ]);

        if ($tecnicoUsuarioId > 0) {
            $stHist = $this->conexion->prepare(
                "INSERT INTO HistorialSolicitudes
                    (SolicitudServicioId, UsuarioId, RolUsuario, Accion, EstadoAnterior, EstadoNuevo, Detalle, FechaRegistro)
                 VALUES (:solicitudId, :usuarioId, 'tecnico', :accion, :anterior, :nuevo, :detalle, :fecha)"
            );
            $stHist->execute([
                ':solicitudId' => $solicitudId,
                ':usuarioId'   => $tecnicoUsuarioId,
                ':accion'      => mb_substr($accion, 0, 80, 'UTF-8'),
                ':anterior'    => mb_substr($estadoAnterior, 0, 30, 'UTF-8'),
                ':nuevo'       => mb_substr($estadoNuevo, 0, 30, 'UTF-8'),
                ':detalle'     => mb_substr($mensajeNotif, 0, 500, 'UTF-8'),
                ':fecha'       => $fechaRegistro,
            ]);

            $stChat = $this->conexion->prepare(
                "INSERT INTO MensajesSolicitud (SolicitudId, RemitenteUsuarioId, RemitenteRol, Contenido, FechaEnvio)
                 VALUES (:solicitudId, :usuarioId, 'tecnico', :contenido, :fecha)"
            );
            $stChat->execute([
                ':solicitudId' => $solicitudId,
                ':usuarioId'   => $tecnicoUsuarioId,
                ':contenido'   => $mensajeChat,
                ':fecha'       => $fechaRegistro,
            ]);
        }

        return true;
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

        [$tarifaMin, $notasLimpias] = decodificarNotas($tecnico['NotasExpectativaPago'] ?? '');
        $tecnico['TarifaPorHoraMin'] = $tarifaMin;
        $tecnico['NotasExpectativaPago'] = $notasLimpias;
        $tecnico['TarifaHoraRango'] = formatearTarifaHoraRango(
            $tarifaMin,
            $tecnico['TarifaPorHoraMax'] !== null ? (float)$tecnico['TarifaPorHoraMax'] : null
        );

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
                                  s.CompletedAt,
                                  u.NombreCompleto AS NombreCliente, u.Telefono AS TelefonoCliente
                           FROM SolicitudesServicio s
                           JOIN Clientes cl ON s.ClienteId = cl.Id
                           JOIN Usuarios u ON cl.UsuarioId = u.Id
                           WHERE s.TecnicoId = :tecnicoId
                           ORDER BY s.FechaCreacion DESC, s.Id DESC";
        $stmtSol = $this->conexion->prepare($sqlSolicitudes);
        $stmtSol->execute([':tecnicoId' => $tecnicoId]);
        $solicitudes = $stmtSol->fetchAll(PDO::FETCH_ASSOC);

        foreach ($solicitudes as &$sol) {
            $estadoActual = trim((string)($sol['Estado'] ?? 'Pendiente'));
            $transicion = self::TRANSICIONES_AVANCE[$estadoActual] ?? ['siguiente' => null, 'etiqueta' => null];
            $sol['SiguienteEstadoBD'] = $transicion['siguiente'];
            $sol['EtiquetaSiguienteEstado'] = $transicion['etiqueta'];
        }
        unset($sol);

        return [
            "success"      => true,
            "tecnicoId"    => $tecnicoId,
            "tecnico"      => $tecnico,
            "catalogo"     => $catalogo,
            "solicitudes"  => $solicitudes,
            "estadisticas" => $this->calcularEstadisticasDesdeSolicitudes($solicitudes, count($catalogo)),
        ];
    }

    public function emitirCotizacion(int $tecnicoId, int $solicitudId, float $montoCop, ?string $nota = null): array {
        if ($solicitudId <= 0 || $montoCop <= 0 || !is_finite($montoCop)) {
            throw new Exception("Ingresa un valor válido en pesos COP mayor a 0.");
        }

        $montoRedondeado = round($montoCop, 2);
        $this->conexion->beginTransaction();

        try {
            $sqlVerify = "SELECT s.Id, s.Estado, s.Especificaciones, s.TipoServicio, s.Direccion,
                                 cl.UsuarioId AS ClienteUsuarioId,
                                 t.UsuarioId AS TecnicoUsuarioId,
                                 uTec.NombreCompleto AS NombreTecnico,
                                 COALESCE(c.Nombre, 'Servicio Técnico') AS CategoriaNombre
                          FROM SolicitudesServicio s
                          JOIN Clientes cl ON cl.Id = s.ClienteId
                          JOIN Tecnicos t ON t.Id = s.TecnicoId
                          JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                          LEFT JOIN Categorias c ON c.Id = s.CategoriaId
                          WHERE s.Id = :id AND s.TecnicoId = :tecnicoId
                          LIMIT 1
                          FOR UPDATE";
            $stmtVerify = $this->conexion->prepare($sqlVerify);
            $stmtVerify->execute([
                ':id'        => $solicitudId,
                ':tecnicoId' => $tecnicoId
            ]);
            $orden = $stmtVerify->fetch(PDO::FETCH_ASSOC);

            if (!$orden) {
                $this->conexion->rollBack();
                throw new Exception("La orden no existe o no pertenece a tu cuenta de técnico.");
            }

            $estadoAnterior = trim((string)($orden['Estado'] ?? 'Pendiente'));
            if ($estadoAnterior === 'Cancelado' || $estadoAnterior === 'Completado') {
                $this->conexion->rollBack();
                throw new Exception("No se puede cotizar una orden ya finalizada o cancelada.");
            }

            $montoFmt = "$" . number_format($montoRedondeado, 0, ',', '.') . " COP";
            $ahora = (string)$this->conexion->query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')")->fetchColumn();
            $fechaLegible = date('d/m/Y H:i', strtotime($ahora));

            $lineaNota = "Cotización ({$fechaLegible}): {$montoFmt}";
            if ($nota !== null && trim($nota) !== '') {
                $lineaNota .= " - " . trim($nota);
            }
            $specsActuales = $this->anexarHitoEspecificaciones($orden['Especificaciones'] ?? '', $lineaNota);

            $nuevoEstado = ($estadoAnterior === 'Pendiente') ? 'Cotizado' : $estadoAnterior;

            $sqlUpdate = "UPDATE SolicitudesServicio
                          SET CostoEstimado = :monto,
                              Estado = :estado,
                              Especificaciones = :specs
                          WHERE Id = :id AND TecnicoId = :tecnicoId AND Estado = :estadoAnterior";

            $stmtUpdate = $this->conexion->prepare($sqlUpdate);
            $stmtUpdate->execute([
                ':monto'          => $montoRedondeado,
                ':estado'         => $nuevoEstado,
                ':specs'          => $specsActuales,
                ':id'             => $solicitudId,
                ':tecnicoId'      => $tecnicoId,
                ':estadoAnterior' => $estadoAnterior,
            ]);

            if ($stmtUpdate->rowCount() < 1) {
                $this->conexion->rollBack();
                throw new Exception("No se pudo guardar la cotización porque la orden cambió de estado.");
            }

            $nombreTecnico = trim((string)($orden['NombreTecnico'] ?? 'Técnico asignado'));
            $categoriaNombre = trim((string)($orden['CategoriaNombre'] ?? 'Servicio Técnico'));

            $tituloNotif = $estadoAnterior === 'Pendiente'
                ? "Cotización recibida - Orden #{$solicitudId}"
                : "Cotización actualizada - Orden #{$solicitudId}";
            $mensajeNotif = "El técnico {$nombreTecnico} envió una cotización de {$montoFmt} para {$categoriaNombre} (Orden #{$solicitudId}). Revísala en Mis Solicitudes.";
            $mensajeChat = "[Notificación de Cotización - Orden #{$solicitudId}] {$lineaNota}.";

            $notificacionEnviada = $this->registrarNotificacionYSeguimientoCliente(
                $orden,
                $solicitudId,
                $estadoAnterior,
                $nuevoEstado,
                $estadoAnterior === 'Pendiente' ? 'Emisión de cotización' : 'Actualización de cotización',
                $tituloNotif,
                $mensajeNotif,
                $mensajeChat,
                $ahora
            );

            $this->conexion->commit();

            return [
                "success"             => true,
                "solicitudId"         => $solicitudId,
                "estadoActual"        => $nuevoEstado,
                "notificacionEnviada" => $notificacionEnviada,
                "estadisticas"        => $this->obtenerEstadisticasTecnico($tecnicoId),
                "message"             => "Cotización de {$montoFmt} enviada para la orden #{$solicitudId}. El cliente ha sido notificado."
            ];
        } catch (Throwable $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }
    }

    public function avanzarEstado(int $tecnicoId, int $solicitudId, ?string $estadoObjetivo = null): array {
        if ($solicitudId <= 0) {
            throw new Exception("ID de solicitud inválido.");
        }

        $this->conexion->beginTransaction();

        try {
            $sqlVerify = "SELECT s.Id, s.Estado, s.Especificaciones, s.TipoServicio, s.Direccion,
                                 s.CostoEstimado,
                                 cl.UsuarioId AS ClienteUsuarioId,
                                 t.UsuarioId AS TecnicoUsuarioId,
                                 uTec.NombreCompleto AS NombreTecnico,
                                 COALESCE(c.Nombre, 'Servicio Técnico') AS CategoriaNombre
                          FROM SolicitudesServicio s
                          JOIN Clientes cl ON cl.Id = s.ClienteId
                          JOIN Tecnicos t ON t.Id = s.TecnicoId
                          JOIN Usuarios uTec ON uTec.Id = t.UsuarioId
                          LEFT JOIN Categorias c ON c.Id = s.CategoriaId
                          WHERE s.Id = :id AND s.TecnicoId = :tecnicoId
                          LIMIT 1
                          FOR UPDATE";
            $stmtVerify = $this->conexion->prepare($sqlVerify);
            $stmtVerify->execute([
                ':id'        => $solicitudId,
                ':tecnicoId' => $tecnicoId
            ]);
            $orden = $stmtVerify->fetch(PDO::FETCH_ASSOC);

            if (!$orden) {
                $this->conexion->rollBack();
                throw new Exception("La orden no existe o no te pertenece.");
            }

            $estadoActual = trim((string)($orden['Estado'] ?? ''));

            if ($estadoActual === 'Pendiente') {
                $this->conexion->rollBack();
                throw new Exception("Primero debes emitir la cotización ('Cotizado') antes de avanzar la orden.");
            }

            $transicion = self::TRANSICIONES_AVANCE[$estadoActual] ?? null;

            if (!$transicion || $transicion['siguiente'] === null) {
                $this->conexion->rollBack();
                throw new Exception("Esta orden ya alcanzó su estado final ({$estadoActual}).");
            }

            $estadoBD = $transicion['siguiente'];
            $etiquetaPaso = $transicion['etiqueta'];

            if ($estadoObjetivo !== null && trim($estadoObjetivo) !== '') {
                $objetivoNorm = mb_strtolower(trim($estadoObjetivo), 'UTF-8');
                $esperadoNorm = mb_strtolower($estadoBD, 'UTF-8');
                if ($objetivoNorm !== $esperadoNorm) {
                    $this->conexion->rollBack();
                    throw new Exception("Transición secuencial inválida: desde '{$estadoActual}' solo puedes avanzar a '{$estadoBD}'.");
                }
            }

            $ahora = (string)$this->conexion->query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')")->fetchColumn();
            $fechaLegible = date('d/m/Y H:i', strtotime($ahora));

            $hitoTexto = "Avance: {$etiquetaPaso} ({$fechaLegible})";
            $specsActualizadas = $this->anexarHitoEspecificaciones($orden['Especificaciones'] ?? '', $hitoTexto);

            if ($estadoBD === 'Completado') {
                $sqlUpdate = "UPDATE SolicitudesServicio
                              SET Estado = :estado,
                                  Especificaciones = :specs,
                                  CompletedAt = :completedAt
                              WHERE Id = :id AND TecnicoId = :tecnicoId AND Estado = :estadoActual";
                $paramsUpdate = [
                    ':estado'       => $estadoBD,
                    ':specs'        => $specsActualizadas,
                    ':completedAt'  => $ahora,
                    ':id'           => $solicitudId,
                    ':tecnicoId'    => $tecnicoId,
                    ':estadoActual' => $estadoActual,
                ];
            } else {
                $sqlUpdate = "UPDATE SolicitudesServicio
                              SET Estado = :estado,
                                  Especificaciones = :specs
                              WHERE Id = :id AND TecnicoId = :tecnicoId AND Estado = :estadoActual";
                $paramsUpdate = [
                    ':estado'       => $estadoBD,
                    ':specs'        => $specsActualizadas,
                    ':id'           => $solicitudId,
                    ':tecnicoId'    => $tecnicoId,
                    ':estadoActual' => $estadoActual,
                ];
            }

            $stmtUpdate = $this->conexion->prepare($sqlUpdate);
            $stmtUpdate->execute($paramsUpdate);

            if ($stmtUpdate->rowCount() < 1) {
                $this->conexion->rollBack();
                throw new Exception("La orden cambió de estado concurrentemente. Actualiza el panel e intenta de nuevo.");
            }

            $nombreTecnico = trim((string)($orden['NombreTecnico'] ?? 'Técnico asignado'));
            $categoriaNombre = trim((string)($orden['CategoriaNombre'] ?? 'Servicio Técnico'));
            $modalidad = trim((string)($orden['TipoServicio'] ?? 'Domicilio'));
            $direccion = trim((string)($orden['Direccion'] ?? ''));
            $lugarTexto = $modalidad === 'Local'
                ? 'el taller / punto físico'
                : ($direccion !== '' ? $direccion : 'tu domicilio');

            if ($estadoBD === 'En Camino') {
                $accionHist = 'Técnico en camino';
                $tituloNotif = "Técnico en camino - Orden #{$solicitudId}";
                $mensajeNotif = "El técnico {$nombreTecnico} va en camino hacia {$lugarTexto} para atender tu servicio de {$categoriaNombre} (Orden #{$solicitudId}).";
                $mensajeChat = "[Seguimiento de Visita - Orden #{$solicitudId}] El técnico {$nombreTecnico} salió en camino hacia {$lugarTexto} ({$fechaLegible}).";
            } elseif ($estadoBD === 'En Domicilio') {
                $accionHist = 'Técnico en domicilio';
                $tituloNotif = "Técnico en domicilio - Orden #{$solicitudId}";
                $mensajeNotif = "El técnico {$nombreTecnico} ha llegado al domicilio y el servicio de {$categoriaNombre} está en proceso de ejecución (Orden #{$solicitudId}).";
                $mensajeChat = "[Seguimiento de Visita - Orden #{$solicitudId}] El técnico {$nombreTecnico} ya se encuentra en el domicilio atendiendo el servicio ({$fechaLegible}).";
            } else {
                $accionHist = 'Servicio completado';
                $tituloNotif = "Servicio completado - Orden #{$solicitudId}";
                $mensajeNotif = "Tu servicio de {$categoriaNombre} (Orden #{$solicitudId}) fue marcado como Completado el {$fechaLegible} por {$nombreTecnico}.";
                $mensajeChat = "[Servicio Completado - Orden #{$solicitudId}] El servicio fue finalizado el {$fechaLegible}. ¡Gracias por usar TecniConecta!";
            }

            $notificacionEnviada = $this->registrarNotificacionYSeguimientoCliente(
                $orden,
                $solicitudId,
                $estadoActual,
                $estadoBD,
                $accionHist,
                $tituloNotif,
                $mensajeNotif,
                $mensajeChat,
                $ahora
            );

            $this->conexion->commit();

            $siguiente = self::TRANSICIONES_AVANCE[$estadoBD] ?? ['siguiente' => null, 'etiqueta' => null];

            return [
                "success"                 => true,
                "solicitudId"             => $solicitudId,
                "estadoAnterior"          => $estadoActual,
                "estadoActual"            => $estadoBD,
                "etiquetaAvance"          => $etiquetaPaso,
                "SiguienteEstadoBD"       => $siguiente['siguiente'],
                "EtiquetaSiguienteEstado" => $siguiente['etiqueta'],
                "completedAt"             => ($estadoBD === 'Completado') ? $ahora : null,
                "notificacionEnviada"     => $notificacionEnviada,
                "estadisticas"            => $this->obtenerEstadisticasTecnico($tecnicoId),
                "message"                 => "Orden #{$solicitudId} actualizada a: {$etiquetaPaso}. El cliente fue notificado automáticamente."
            ];
        } catch (Throwable $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            throw $e;
        }
    }
}

// --- ROUTER DE PETICIONES ---
header('Content-Type: application/json; charset=utf-8');

try {
    $controller = new TecnicoDashboardController();
    $tecnicoId = $controller->resolverTecnicoId();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($controller->obtenerDatosDashboard($tecnicoId), JSON_UNESCAPED_UNICODE);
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
            echo json_encode($controller->emitirCotizacion($tecnicoId, $solicitudId, $montoCop, $nota), JSON_UNESCAPED_UNICODE);
            exit;
        }

        if ($accion === 'avanzar_estado') {
            $solicitudId = (int)($datos['solicitud_id'] ?? 0);
            $estadoObjetivo = isset($datos['estado_objetivo'])
                ? (string)$datos['estado_objetivo']
                : (isset($datos['nuevo_estado']) ? (string)$datos['nuevo_estado'] : null);
            echo json_encode($controller->avanzarEstado($tecnicoId, $solicitudId, $estadoObjetivo), JSON_UNESCAPED_UNICODE);
            exit;
        }

        throw new Exception("Acción no reconocida.");
    }

    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Método no permitido."], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}