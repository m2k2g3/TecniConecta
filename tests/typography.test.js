const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const vistas = path.join(root, 'vistas');
const css = fs.readFileSync(
  path.join(root, 'assets/css/typography.css'),
  'utf8'
);

function listarHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return listarHtml(ruta);
    return entrada.name.endsWith('.html') && !entrada.name.startsWith('_')
      ? [ruta]
      : [];
  });
}

test('todas las vistas cargan la tipografía universal', () => {
  const paginas = listarHtml(vistas);
  assert.ok(paginas.length >= 20);

  for (const pagina of paginas) {
    const html = fs.readFileSync(pagina, 'utf8');
    assert.match(
      html,
      /assets\/css\/typography\.css/,
      path.relative(root, pagina)
    );
  }
});

test('Plus Jakarta Sans carga pesos 400-700 con swap y fallback', () => {
  assert.match(css, /family=Plus\+Jakarta\+Sans:wght@400;500;600;700&display=swap/);
  assert.match(css, /--font-base:\s*"Plus Jakarta Sans",\s*system-ui,\s*sans-serif/);
});

test('herencia y escala tipográfica cubren controles y terceros', () => {
  assert.match(css, /--font-size-display:\s*2rem/);
  assert.match(css, /--font-size-title:\s*1\.5rem/);
  assert.match(css, /--font-weight-bold:\s*700/);
  assert.match(css, /input,\s*select,\s*textarea,\s*button/);
  assert.match(css, /font:\s*inherit/);
  assert.match(css, /\.swal2-popup/);
  assert.match(css, /\.tooltip-inner/);
  assert.match(css, /\.dropdown-menu/);
});

test('no quedan fuentes antiguas en HTML o CSS', () => {
  const archivos = [
    ...listarHtml(vistas),
    ...fs.readdirSync(path.join(root, 'assets/css'), { withFileTypes: true })
      .filter((entrada) => entrada.isFile() && entrada.name.endsWith('.css'))
      .map((entrada) => path.join(root, 'assets/css', entrada.name)),
  ];

  for (const archivo of archivos) {
    const contenido = fs.readFileSync(archivo, 'utf8');
    assert.doesNotMatch(contenido, /font-family\s*:\s*['"]?(?:Inter|Segoe UI)/i);
  }
});
