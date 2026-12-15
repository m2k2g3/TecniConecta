const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(
  path.join(root, 'assets/js/cliente/dashboardCliente.js'),
  'utf8'
);
const css = fs.readFileSync(
  path.join(root, 'assets/css/tecni-theme.css'),
  'utf8'
);

function crearContexto() {
  const grid = { innerHTML: '' };
  const documentStub = {
    addEventListener() {},
    getElementById(id) {
      return id === 'gridTecnicosAprobados' ? grid : null;
    },
    createElement() {
      return {
        textContent: '',
        get innerHTML() {
          return this.textContent
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;');
        }
      };
    }
  };
  const context = {
    console,
    document: documentStub,
    window: { addEventListener() {} },
    fetch: async () => ({ ok: false }),
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, grid };
}

test('aplica el borde semántico por categoría', () => {
  const { context } = crearContexto();
  assert.equal(context.obtenerClaseCategoria('Electricidad'), 'tech-profile-card--electricidad');
  assert.match(css, /\.tech-profile-card--electricidad\s*\{[^}]*--tech-profile-accent:\s*#FACC15/s);
});

test('formatea COP con separador de miles', () => {
  const { context } = crearContexto();
  assert.equal(context.formatearCOP(50000), '$50.000 COP');
});

test('formatea promedio con punto y sin reseñas', () => {
  const { context } = crearContexto();
  assert.equal(context.formatearCalificacion(4.8, 3), '4.8 / 5.0');
  assert.equal(context.formatearCalificacion(null, 0), 'Sin calificaciones');
});

test('muestra taller y dirección solo cuando tiene ubicación física', () => {
  const { context, grid } = crearContexto();
  context.renderRecommendedServices([{
    id: 1,
    nombre: 'Ana',
    categoria: 'Electricidad',
    anos_experiencia: 8,
    precio_base_visita: 50000,
    tiene_ubicacion_fisica: 1,
    direccion_fisica: 'Carrera 10 # 20-30',
    promedio_calificacion: 4.8,
    total_resenas: 3
  }]);
  assert.match(grid.innerHTML, /Taller físico/);
  assert.match(grid.innerHTML, /Carrera 10 # 20-30/);

  context.renderRecommendedServices([{
    id: 2,
    nombre: 'Luis',
    categoria: 'Plomería',
    anos_experiencia: 5,
    precio_base_visita: 40000,
    tiene_ubicacion_fisica: 0,
    direccion_fisica: 'Dirección que no debe mostrarse',
    promedio_calificacion: null,
    total_resenas: 0
  }]);
  assert.match(grid.innerHTML, /Atención a domicilio/);
  assert.doesNotMatch(grid.innerHTML, /Dirección que no debe mostrarse/);
  assert.doesNotMatch(grid.innerHTML, /Taller físico/);
});

test('muestra modalidad, experiencia y estado sin reseñas', () => {
  const { context, grid } = crearContexto();
  context.renderRecommendedServices([{
    id: 3,
    nombre: 'Carlos',
    categoria: 'Soporte técnico',
    anos_experiencia: 0,
    precio_base_visita: 30000,
    tiene_ubicacion_fisica: 0,
    direccion_fisica: null,
    promedio_calificacion: null,
    total_resenas: 0
  }]);
  assert.match(grid.innerHTML, /Atención a domicilio/);
  assert.match(grid.innerHTML, /0 años exp\./);
  assert.match(grid.innerHTML, /Sin calificaciones/);
});

test('incluye reglas responsive para textos largos', () => {
  assert.match(css, /@media \(max-width: 575\.98px\)/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /word-break:\s*break-word/);
});
