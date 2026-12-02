<?php
require_once __DIR__ . '/../../config/conexion.php';

class Usuario {
    public static function buscarPorEmail(string $email): ?array {
        $sql = 'SELECT u.Id, u.NombreCompleto, u.CorreoElectronico, u.ContrasenaHash,
                       u.Rol, u.EstaActivo, t.EstadoVerificacion
                FROM Usuarios u
                LEFT JOIN Tecnicos t ON t.UsuarioId = u.Id
                WHERE u.CorreoElectronico = :email
                LIMIT 1';
        $conexion = obtenerConexion();
        $st = $conexion->prepare($sql);
        $st->execute([':email' => $email]);
        return $st->fetch() ?: null;
    }

    public static function buscarPorId(int $id): ?array {
        $sql = 'SELECT Id, NombreCompleto, CorreoElectronico, Rol, Telefono, Direccion, Ciudad, UrlFotoPerfil, EstaActivo
                FROM Usuarios
                WHERE Id = ?
                LIMIT 1';
        $conexion = obtenerConexion();
        $st = $conexion->prepare($sql);
        $st->execute([$id]);
        return $st->fetch() ?: null;
    }

    public static function eliminarPermanente(int $usuarioId): bool {
        $conexion = obtenerConexion();
        try {
            $conexion->beginTransaction();

            // Obtener Id de perfil Cliente si existe
            $stCliente = $conexion->prepare('SELECT Id FROM Clientes WHERE UsuarioId = ? LIMIT 1');
            $stCliente->execute([$usuarioId]);
            $cliente = $stCliente->fetch();

            // Eliminar mensajes de chat donde participe el usuario
            $stChat = $conexion->prepare('DELETE FROM MensajesChat WHERE UsuarioRemitenteId = ? OR UsuarioReceptorId = ?');
            $stChat->execute([$usuarioId, $usuarioId]);

            if ($cliente) {
                $clienteId = (int)$cliente['Id'];

                // Eliminar notificaciones asociadas a sus solicitudes
                $stNotifSol = $conexion->prepare(
                    'DELETE FROM Notificaciones WHERE SolicitudServicioId IN (SELECT Id FROM SolicitudesServicio WHERE ClienteId = ?)'
                );
                $stNotifSol->execute([$clienteId]);

                // Eliminar reseñas y solicitudes del cliente
                $stResenas = $conexion->prepare('DELETE FROM Resenas WHERE ClienteId = ?');
                $stResenas->execute([$clienteId]);

                $stSolicitudes = $conexion->prepare('DELETE FROM SolicitudesServicio WHERE ClienteId = ?');
                $stSolicitudes->execute([$clienteId]);
            }

            // Eliminar notificaciones directas del usuario
            $stNotif = $conexion->prepare('DELETE FROM Notificaciones WHERE UsuarioId = ?');
            $stNotif->execute([$usuarioId]);

            // Eliminar perfil cliente y registro principal de usuario
            $stDelCliente = $conexion->prepare('DELETE FROM Clientes WHERE UsuarioId = ?');
            $stDelCliente->execute([$usuarioId]);

            $stDelUsuario = $conexion->prepare('DELETE FROM Usuarios WHERE Id = ?');
            $stDelUsuario->execute([$usuarioId]);

            $conexion->commit();
            return $stDelUsuario->rowCount() > 0;
        } catch (Exception $e) {
            if ($conexion->inTransaction()) {
                $conexion->rollBack();
            }
            throw $e;
        }
    }
}

// Mantener compatibilidad con funciones previas si algún script la llama directamente
if (!function_exists('buscarUsuarioPorEmail')) {
    function buscarUsuarioPorEmail(string $email): ?array {
        return Usuario::buscarPorEmail($email);
    }
}