<?php
// backend/controllers/registro_technician.php
require_once __DIR__ . '/../../config/conexion.php';

class RegistroTecnico {
    private $conexion;

    public function __construct() {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
    }

    public function registrar($datos, $archivo) {
        try {
            $nombre   = trim((string)($datos['nombre'] ?? ''));
            $correo   = strtolower(trim((string)($datos['correo'] ?? '')));
            $password = (string)($datos['password'] ?? '');

            if ($nombre === '' || !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
                throw new Exception("Nombre y correo electrónico válidos son obligatorios.");
            }
            if (strlen($password) < 6) {
                throw new Exception("La contraseña debe tener al menos 6 caracteres.");
            }

            // 1. Validar si el correo ya existe en la base de datos
            $sqlCheck = "SELECT COUNT(*) FROM Usuarios WHERE LOWER(TRIM(CorreoElectronico)) = :correo";
            $stmtCheck = $this->conexion->prepare($sqlCheck);
            $stmtCheck->execute([':correo' => $correo]);
            if ($stmtCheck->fetchColumn() > 0) {
                throw new Exception("Este correo electrónico ya está registrado.");
            }

            // 2. Validar que se haya subido un archivo
            if (!isset($archivo) || $archivo['error'] !== UPLOAD_ERR_OK) {
                throw new Exception("Debes adjuntar tu documento de acreditación legítima.");
            }

            // Límite de 20 MB
            if ($archivo['size'] > 20 * 1024 * 1024) {
                throw new Exception("El archivo supera el límite máximo de 20 MB.");
            }

            // Extensiones permitidas
            $extension = strtolower(pathinfo($archivo['name'], PATHINFO_EXTENSION));
            $permitidos = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];
            if (!in_array($extension, $permitidos)) {
                throw new Exception("Formato no válido. Usa PDF, JPG, PNG o WEBP.");
            }

            // Guardar archivo de forma segura con identificador único
            $nombreUnico = uniqid('doc_', true) . '.' . $extension;
            $carpeta = __DIR__ . '/../../uploads/documents/';
            if (!is_dir($carpeta)) {
                mkdir($carpeta, 0755, true);
            }

            $rutaDestino = $carpeta . $nombreUnico;
            if (!move_uploaded_file($archivo['tmp_name'], $rutaDestino)) {
                throw new Exception("Error al guardar el archivo en el servidor.");
            }

            $rutaBD = 'uploads/documents/' . $nombreUnico;
            $passwordHash = password_hash($password, PASSWORD_DEFAULT);

            // 3. Iniciar transacción segura para insertar en ambas tablas relacionadas
            $this->conexion->beginTransaction();

            // Insertar en Usuarios
            $sqlUsuario = "INSERT INTO Usuarios (NombreCompleto, CorreoElectronico, ContrasenaHash, Rol, Telefono, EstaActivo) 
                           VALUES (:nombre, :correo, :password, 'Tecnico', :telefono, 1)";
            $stmtUsuario = $this->conexion->prepare($sqlUsuario);
            $stmtUsuario->execute([
                ':nombre' => $nombre,
                ':correo' => $correo,
                ':password' => $passwordHash,
                ':telefono' => trim((string)($datos['telefono'] ?? '')) ?: null
            ]);

            $usuarioId = $this->conexion->lastInsertId();

            // Insertar en Tecnicos (Estado Pendiente y IsVerified = 0 / Falso)
            $sqlTecnico = "INSERT INTO Tecnicos (UsuarioId, Rol, CategoriaId, AnosExperiencia, PrecioBaseVisita, EstadoVerificacion, UrlDocumentoVerificacion, ServiciosOfrecidos) 
                           VALUES (:usuarioId, 'Tecnico', 1, :experiencia, :tarifa, 'Pendiente', :documento, :especialidad)";
            $stmtTecnico = $this->conexion->prepare($sqlTecnico);
            $stmtTecnico->execute([
                ':usuarioId' => $usuarioId,
                ':experiencia' => $datos['experiencia'] ?? 0,
                ':tarifa' => $datos['tarifa'] ?? 0,
                ':documento' => $rutaBD,
                ':especialidad' => $datos['especialidad_detallada'] ?? null
            ]);

            $this->conexion->commit();

            return [
                "success" => true, 
                "message" => "¡Registro exitoso! Tu cuenta está en proceso de revisión por parte del Administrador. Podrás ingresar cuando tus documentos sean aprobados."
            ];

        } catch (Exception $e) {
            if ($this->conexion->inTransaction()) {
                $this->conexion->rollBack();
            }
            return ["success" => false, "message" => $e->getMessage()];
        }
    }
}

// Procesar la solicitud POST
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    header('Content-Type: application/json');
    $controlador = new RegistroTecnico();
    echo json_encode($controlador->registrar($_POST, $_FILES['documentos'] ?? null));
    exit;
}