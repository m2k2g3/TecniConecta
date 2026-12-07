(() => {
  const script = document.currentScript;
  const API = new URL('../../../backend/controllers/ValidacionTecnicoController.php', script.src).href;

  const lista = document.getElementById('lista');
  const alertas = document.getElementById('alertas');
  const docFrame = document.getElementById('docFrame');
  const modalDoc = new bootstrap.Modal('#modalDoc');
  const modalRechazo = new bootstrap.Modal('#modalRechazo');

  let aspirantes = [];
  let idRechazo = null;

  // Evita que un texto con HTML se ejecute en la página
  const esc = (t) => {
    const d = document.createElement('div');
    d.textContent = t ?? '';
    return d.innerHTML;
  };

  const mensajeError = (e) =>
    e instanceof TypeError
      ? 'No se pudo conectar con el servidor. Revisa que Laragon esté encendido.'
      : e.message;

  function avisar(texto, tipo = 'success') {
    alertas.innerHTML =
      `<div class="alert alert-${tipo} alert-dismissible fade show" role="alert">${esc(texto)}` +
      '<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>';
  }

  function errorMotivo(texto) {
    const el = document.getElementById('errorMotivo');
    el.textContent = texto;
    el.classList.toggle('d-none', !texto);
  }

  async function pedir(accion, opciones = {}) {
    const res = await fetch(`${API}?accion=${accion}`, { credentials: 'same-origin', ...opciones });
    const datos = await res.json();
    if (!datos.ok) throw new Error(datos.mensaje || 'Error inesperado');
    return datos;
  }

  function dibujar() {
    if (!aspirantes.length) {
      lista.innerHTML =
        '<div class="col-12"><div class="tarjeta p-4 text-center suave">' +
        '<i class="bi bi-check2-circle fs-2"></i>' +
        '<p class="mb-0 mt-2">No hay técnicos pendientes de revisión.</p></div></div>';
      return;
    }
    lista.innerHTML = aspirantes.map((a) => `
      <div class="col-12 col-lg-6">
        <div class="tarjeta p-3 h-100 d-flex flex-column">
          <div class="d-flex justify-content-between">
            <h2 class="h5 mb-1">${esc(a.nombre)}</h2>
            <span class="badge text-bg-warning align-self-start">Pendiente</span>
          </div>
          <p class="suave small mb-2">${esc(a.correo)} · ${esc(a.telefono) || 'Sin teléfono'} · ${esc(a.ciudad) || 'Sin ciudad'}</p>
          <p class="small mb-1"><strong>Experiencia:</strong> ${Number(a.anosExperiencia)} años</p>
          <p class="small mb-3"><strong>Servicios:</strong> ${esc(a.servicios) || '—'}</p>
          <div class="mt-auto d-flex flex-wrap gap-2" data-id="${Number(a.id)}">
            <button class="btn btn-sm btn-outline-info" data-accion="ver" ${a.tieneDocumento ? '' : 'disabled'}>
              <i class="bi bi-file-earmark-text"></i> ${a.tieneDocumento ? 'Ver documento' : 'Sin documento'}
            </button>
            <button class="btn btn-sm btn-success" data-accion="aprobar" ${a.tieneDocumento ? '' : 'disabled'}>
              <i class="bi bi-check-lg"></i> Aprobar
            </button>
            <button class="btn btn-sm btn-outline-danger" data-accion="rechazar">
              <i class="bi bi-x-lg"></i> Rechazar
            </button>
          </div>
        </div>
      </div>`).join('');
  }

  async function cargar() {
    try {
      aspirantes = (await pedir('listar')).aspirantes;
      dibujar();
    } catch (e) {
      lista.innerHTML = '';
      avisar(mensajeError(e), 'danger');
    }
  }

  async function decidir(accion, cuerpo) {
    try {
      const r = await pedir(accion, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      avisar(r.mensaje);
    } catch (e) {
      avisar(mensajeError(e), 'danger');
    }
    await cargar();
  }

  lista.addEventListener('click', async (ev) => {
    const boton = ev.target.closest('button[data-accion]');
    if (!boton) return;
    const id = Number(boton.parentElement.dataset.id);
    const tecnico = aspirantes.find((a) => a.id === id);
    if (!tecnico) return;

    if (boton.dataset.accion === 'ver') {
      document.getElementById('docTitulo').textContent = `Documento de ${tecnico.nombre}`;
      docFrame.src = `${API}?accion=documento&id=${id}`;
      modalDoc.show();
    } else if (boton.dataset.accion === 'aprobar') {
      if (confirm(`¿Aprobar a ${tecnico.nombre}? Podrá iniciar sesión en la plataforma.`)) {
        await decidir('aprobar', { id });
      }
    } else {
      idRechazo = id;
      document.getElementById('rechazoNombre').textContent = `Vas a rechazar a ${tecnico.nombre}.`;
      document.getElementById('motivo').value = '';
      errorMotivo('');
      modalRechazo.show();
    }
  });

  document.getElementById('btnConfirmarRechazo').addEventListener('click', async () => {
    const motivo = document.getElementById('motivo').value.trim();
    if (motivo.length < 10) {
      errorMotivo('Escribe el motivo del rechazo (mínimo 10 caracteres).');
      return;
    }
    modalRechazo.hide();
    await decidir('rechazar', { id: idRechazo, motivo });
  });

  // Al cerrar el visor se vacía el iframe para no dejar el documento cargado
  document.getElementById('modalDoc').addEventListener('hidden.bs.modal', () => {
    docFrame.src = 'about:blank';
  });

  cargar();
})();