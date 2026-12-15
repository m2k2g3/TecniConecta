const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(
  path.join(root, 'assets/js/cliente/client-nav.js'),
  'utf8'
);
const clientPages = [
  'dashboardCliente.html',
  'mis-solicitudes.html',
  'cotizacion-rapida.html',
  'notificaciones.html',
  'profile-client.html'
];

function renderizarNav(fileName) {
  const container = { innerHTML: '' };
  const context = {
    document: {
      getElementById(id) {
        return id === 'clientNavContainer' ? container : null;
      }
    },
    window: { location: { pathname: `/vistas/cliente/${fileName}` } }
  };
  vm.runInNewContext(script, context);
  return container.innerHTML;
}

test('todas las vistas autenticadas del cliente usan la navegación compartida', () => {
  for (const fileName of clientPages) {
    const html = fs.readFileSync(
      path.join(root, 'vistas/cliente', fileName),
      'utf8'
    );
    assert.match(html, /id="clientNavContainer"/, fileName);
    assert.match(html, /assets\/js\/cliente\/client-nav\.js/, fileName);
  }
});

test('mantiene enlaces de cliente y marca la vista actual de forma accesible', () => {
  const expectedActiveByPage = {
    'dashboardCliente.html': 'panel',
    'mis-solicitudes.html': 'solicitudes',
    'cotizacion-rapida.html': 'solicitar',
    'notificaciones.html': 'notificaciones',
    'profile-client.html': 'perfil'
  };

  for (const [fileName, activePage] of Object.entries(expectedActiveByPage)) {
    const html = renderizarNav(fileName);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
    assert.match(
      html,
      new RegExp(`data-nav="${activePage}"[^>]*aria-current="page"`)
    );
    assert.match(html, /href="mis-solicitudes\.html"/);
    assert.match(html, /href="dashboardCliente\.html#seccionChatCliente"/);
    assert.match(html, /id="subnavNotifCount"/);
    assert.match(html, /aria-label="Navegación de cliente"/);
  }
});

test('no marca una sección activa en una ruta que no pertenece al cliente', () => {
  const html = renderizarNav('otra-vista.html');
  assert.doesNotMatch(html, /aria-current="page"/);
});
