const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const leer = (ruta) => fs.readFileSync(path.join(root, ruta), 'utf8');

test('logout usa POST, token antiforgery y reemplaza el historial', () => {
  const guard = leer('assets/js/auth/guard.js');
  assert.match(guard, /method:\s*'POST'/);
  assert.match(guard, /X-CSRF-Token/);
  assert.match(guard, /location\.replace/);
  assert.match(guard, /event\.persisted/);
});

test('login muestra confirmación después del logout', () => {
  const login = leer('assets/js/auth/login.js');
  assert.match(login, /params\.get\('logout'\)\s*===\s*'1'/);
  assert.match(login, /Sesión cerrada correctamente/);
});

test('las vistas usan rutas protegidas y el layout admin comparte el logout', () => {
  const paginas = [
    'vistas/cliente/dashboardCliente.html',
    'vistas/tecnico/panel_technician.html',
  ];
  const vistasAdmin = [
    'vistas/admin/dashboard.html',
    'vistas/admin/Validaciones.html',
    'vistas/admin/tecnicos.html',
    'vistas/admin/solicitudes.html',
    'vistas/admin/Clientes.html',
    'vistas/admin/reportes.html',
  ];

  for (const pagina of paginas) {
    const html = leer(pagina);
    assert.match(html, /guard\.js\?v=20261215[^>]*data-rol=/, pagina);
    assert.match(html, /window\.cerrarSesion/, pagina);
  }

  for (const pagina of vistasAdmin) {
    const html = leer(pagina);
    assert.match(html, /guard\.js\?v=20261215[^>]*data-rol="admin"/, pagina);
    assert.match(html, /assets\/js\/Admin\/admin-layout\.js/, pagina);
  }

  const adminLayout = leer('assets/js/Admin/admin-layout.js');
  assert.match(adminLayout, /window\.cerrarSesion/);
});

test('logout elimina cookie y sesión del servidor', () => {
  const guard = leer('backend/middleware/guard.php');
  assert.match(guard, /setcookie\(/);
  assert.match(guard, /session_destroy\(\)/);
});
