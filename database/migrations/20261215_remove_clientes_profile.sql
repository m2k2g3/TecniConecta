-- Migration: replace Clientes.Id with Usuarios.Id and remove the redundant table.
-- Run once against an existing proyecto_1 database before deploying the updated app.

ALTER TABLE SolicitudesServicio
    ADD COLUMN ClienteUsuarioId INT NULL AFTER ClienteId;

UPDATE SolicitudesServicio s
INNER JOIN Clientes c ON c.Id = s.ClienteId
SET s.ClienteUsuarioId = c.UsuarioId;

ALTER TABLE Resenas
    ADD COLUMN ClienteUsuarioId INT NULL AFTER ClienteId;

UPDATE Resenas r
INNER JOIN Clientes c ON c.Id = r.ClienteId
SET r.ClienteUsuarioId = c.UsuarioId;

ALTER TABLE SolicitudesServicio
    DROP FOREIGN KEY FK_Solicitudes_Clientes,
    DROP INDEX IX_SolicitudesServicio_Cliente,
    DROP COLUMN ClienteId,
    MODIFY COLUMN ClienteUsuarioId INT NOT NULL,
    ADD INDEX IX_SolicitudesServicio_Cliente (ClienteUsuarioId, Estado),
    ADD CONSTRAINT FK_Solicitudes_Usuarios
        FOREIGN KEY (ClienteUsuarioId) REFERENCES Usuarios(Id);

ALTER TABLE Resenas
    DROP FOREIGN KEY FK_Resenas_Clientes,
    DROP INDEX FK_Resenas_Clientes,
    DROP COLUMN ClienteId,
    MODIFY COLUMN ClienteUsuarioId INT NOT NULL,
    ADD CONSTRAINT FK_Resenas_Usuarios
        FOREIGN KEY (ClienteUsuarioId) REFERENCES Usuarios(Id);

DROP TABLE Clientes;
