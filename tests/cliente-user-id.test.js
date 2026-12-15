const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('el esquema elimina el perfil redundante y relaciona clientes con Usuarios.Id', () => {
  const schema = read('database/schema.sql');
  assert.doesNotMatch(schema, /CREATE TABLE Clientes\s*\(/i);
  assert.match(schema, /ClienteUsuarioId\s+INT NOT NULL/);
  assert.match(schema, /FOREIGN KEY \(ClienteUsuarioId\) REFERENCES Usuarios\(Id\)/);
});

test('el registro crea solo el usuario y las solicitudes usan el id autenticado', () => {
  const auth = read('backend/controllers/AuthController.php');
  const quote = read('backend/controllers/CotizacionController.php');
  assert.doesNotMatch(auth, /INSERT INTO Clientes/i);
  assert.match(quote, /ClienteUsuarioId/);
  assert.match(quote, /\$idUsuario,/);
});

test('los controladores de cliente y técnico consultan por ClienteUsuarioId', () => {
  const controllers = [
    'backend/controllers/AdminClientesController.php',
    'backend/controllers/AdminDashboardController.php',
    'backend/controllers/AdminSolicitudesController.php',
    'backend/controllers/DashboardClienteController.php',
    'backend/controllers/MisSolicitudesController.php',
    'backend/controllers/MensajesClienteController.php',
    'backend/controllers/MensajesTecnicoController.php',
    'backend/controllers/CotizacionTecnicoController.php',
    'backend/controllers/TecnicoDashboardController.php',
    'backend/models/Usuario.php'
  ];

  for (const file of controllers) {
    const source = read(file);
    assert.doesNotMatch(source, /\b(?:FROM|JOIN|INTO)\s+Clientes\b/i, file);
    assert.doesNotMatch(source, /\bs\.ClienteId\b/, file);
  }
});

test('los datos semilla almacenan el id de usuario cliente', () => {
  const seeds = read('database/seeds.sql');
  assert.doesNotMatch(seeds, /INSERT INTO Clientes/i);
  assert.match(seeds, /SolicitudesServicio \(ClienteUsuarioId,/);
  assert.match(seeds, /Resenas \(SolicitudServicioId, ClienteUsuarioId,/);
});
