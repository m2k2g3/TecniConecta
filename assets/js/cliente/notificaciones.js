// assets/js/cliente/notificaciones.js

const NOTIF_API = '../../backend/controllers/NotificacionesController.php';
const MENSAJES_API = '../../backend/controllers/MensajesClienteController.php';

let todasNotificaciones = [];
let categoriaSeleccionada = 'Todas';
let chatActivoId = null;

function mostrarAlertaNotif(mensaje, tipo = 'info') {
  const container = document.getElementById('notifAlertContainer');
  if (!container) return;
  container.innerHTML = `
    <div class="alert alert-${tipo} alert-dismissible fade show py-2 small mb-3" role="alert">
      ${mensaje}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;
}

function formatearFecha(fechaRaw) {
  if (!fechaRaw) return 'Reciente';
  const d = new Date(fechaRaw.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return fechaRaw;
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function obtenerClaseCategoria(categoria) {
  if (categoria === 'Completadas') return 'cat-completadas';
  if (categoria === 'En Proceso') return 'cat-en-proceso';
  return 'cat-cotizaciones';
}

function actualizarContadoresUI() {
  const noLeidas = todasNotificaciones.filter(n => !n.leida).length;
  const cotizaciones = todasNotificaciones.filter(n => n.categoria === 'Cotizaciones').length;
  const enProceso = todasNotificaciones.filter(n => n.categoria === 'En Proceso').length;
  const completadas = todasNotificaciones.filter(n => n.categoria === 'Completadas').length;

  const topBadge = document.getElementById('topbarNotifBadge');
  const subBadge = document.getElementById('subnavNotifCount');
  if (topBadge) topBadge.textContent = noLeidas;
  if (subBadge) subBadge.textContent = noLeidas;

  const mapCounts = {
    countTodas: todasNotificaciones.length,
    countCotizaciones: cotizaciones,
    countEnProceso: enProceso,
    countCompletadas: completadas
  };

  Object.entries(mapCounts).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });

  const btnTodas = document.getElementById('btnMarcarTodas');
  if (btnTodas) {
    btnTodas.disabled = noLeidas === 0;
  }
}

function renderizarNotificaciones() {
  const lista = document.getElementById('listaNotificaciones');
  if (!lista) return;

  const filtradas = categoriaSeleccionada === 'Todas'
    ? todasNotificaciones
    : todasNotificaciones.filter(n => n.categoria === categoriaSeleccionada);

  if (!filtradas.length) {
    lista.innerHTML = `
      <div class="empty-notif-box">
        <i class="bi bi-bell-slash fs-1 text-info d-block mb-2"></i>
        <h2 class="h6 fw-bold text-white mb-1">No hay notificaciones en "${categoriaSeleccionada}"</h2>
        <p class="small text-secondary mb-3">
          Cuando recibas avisos de cotizaciones, servicios en curso o trabajos completados aparecerán aquí.
        </p>
        ${categoriaSeleccionada !== 'Todas'
          ? '<button type="button" class="btn btn-info btn-sm fw-bold text-dark rounded-pill px-3" onclick="seleccionarTab(\'Todas\')">Ver todas las notificaciones</button>'
          : ''}
      </div>
    `;
    return;
  }

  lista.innerHTML = filtradas.map(n => {
    const badgeClass = obtenerClaseCategoria(n.categoria);
    const solicitudParam = n.solicitud_id ? `?solicitud=${encodeURIComponent(n.solicitud_id)}` : '';
    const tecnicoEsc = encodeURIComponent(n.tecnico || 'Técnico');

    return `
      <article class="notif-card ${n.leida ? '' : 'unread'}" data-notif-id="${n.id}">
        <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-start gap-3">
          <div class="flex-grow-1">
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span class="notif-cat-badge ${badgeClass}">${n.categoria}</span>
              ${!n.leida ? '<span class="badge bg-info text-dark fw-bold">Nueva</span>' : '<span class="badge bg-secondary bg-opacity-25 text-secondary">Leída</span>'}
              <span class="small text-secondary ms-md-2">
                <i class="bi bi-clock me-1"></i>${formatearFecha(n.fecha)}
              </span>
            </div>

            <h3 class="h6 fw-bold text-white mb-1">${n.titulo}</h3>
            <p class="small text-light opacity-75 mb-2">${n.mensaje || 'Actualización sobre tu servicio técnico.'}</p>

            <div class="d-flex flex-wrap gap-3 small text-secondary">
              ${n.solicitud_id ? `<span><i class="bi bi-hash text-info"></i>Solicitud #${n.solicitud_id}</span>` : ''}
              ${n.tecnico ? `<span><i class="bi bi-person-badge text-info me-1"></i>${n.tecnico}</span>` : ''}
              ${n.costo_estimado !== null ? `<span class="text-info fw-semibold"><i class="bi bi-cash-coin me-1"></i>$${Number(n.costo_estimado).toLocaleString('es-CO')} COP</span>` : ''}
            </div>
          </div>

          <!-- Acciones directas y marcado de lectura -->
          <div class="d-flex flex-wrap gap-2 align-items-center flex-shrink-0">
            <a href="mis-solicitudes.html${solicitudParam}" class="btn btn-tc-primary">
              <i class="bi bi-file-earmark-text me-1"></i>Ver solicitud
            </a>
            <button type="button" class="btn btn-outline-light btn-sm" onclick="abrirChatServicio(${n.id}, '${tecnicoEsc}', ${n.solicitud_id || 0})">
              <i class="bi bi-chat-dots me-1"></i>Abrir chat
            </button>
            ${!n.leida
              ? `<button type="button" class="btn btn-outline-info btn-sm" onclick="marcarNotificacionLeida(${n.id})">
                   <i class="bi bi-check2 me-1"></i>Marcar como leída
                 </button>`
              : ''}
          </div>
        </div>
      </article>
    `;
  }).join('');
}

window.seleccionarTab = function (categoria) {
  categoriaSeleccionada = categoria;
  document.querySelectorAll('#notifTabs .notif-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.categoria === categoria);
  });
  renderizarNotificaciones();
};

window.marcarNotificacionLeida = async function (id) {
  const notif = todasNotificaciones.find(n => n.id === id);
  if (!notif || notif.leida) return;

  try {
    const resp = await fetch(`${NOTIF_API}?action=marcar-leida`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.mensaje || 'No se pudo marcar como leída.');
    }
    notif.leida = true;
    actualizarContadoresUI();
    renderizarNotificaciones();
  } catch (err) {
    mostrarAlertaNotif(err.message || 'Error al actualizar la notificación.', 'danger');
  }
};

async function marcarTodasComoLeidas() {
  const hayNoLeidas = todasNotificaciones.some(n => !n.leida);
  if (!hayNoLeidas) return;

  try {
    const resp = await fetch(`${NOTIF_API}?action=marcar-leida`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ todas: true })
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.mensaje || 'No se pudieron marcar todas como leídas.');
    }
    todasNotificaciones.forEach(n => { n.leida = true; });
    actualizarContadoresUI();
    renderizarNotificaciones();
    mostrarAlertaNotif('Todas las notificaciones han sido marcadas como leídas.', 'success');
  } catch (err) {
    mostrarAlertaNotif(err.message || 'Error al marcar las notificaciones.', 'danger');
  }
}

window.abrirChatServicio = function (notifId, tecnicoEncoded, solicitudId) {
  chatActivoId = solicitudId || null;
  const tecnico = decodeURIComponent(tecnicoEncoded || 'Técnico');
  const sub = document.getElementById('chatSubtitulo');
  if (sub) {
    sub.textContent = solicitudId ? `${tecnico} · Solicitud #${solicitudId}` : tecnico;
  }

  const box = document.getElementById('chatMensajesBox');
  const modal = new bootstrap.Modal(document.getElementById('modalChatNotif'));
  modal.show();

  if (!solicitudId) {
    box.innerHTML = '<p class="small text-secondary text-center mb-0">Esta notificación no tiene una solicitud asociada.</p>';
    return;
  }

  cargarMensajesChat(solicitudId);
};

function pintarMensajesChat(box, mensajes) {
  if (!box) return;
  box.innerHTML = mensajes.map(m => {
    const propio = m.propio || String(m.RemitenteRol || '').toLowerCase() === 'cliente';
    const autor = m.autor || (propio ? 'Tú' : 'Técnico');
    const texto = m.texto || m.Contenido || '';
    return `
      <div class="p-2 rounded-3 small ${propio ? 'bg-primary bg-opacity-25 align-self-end text-end' : 'bg-secondary bg-opacity-25 align-self-start'}" style="max-width: 85%;">
        <div class="fw-bold text-info" style="font-size: 0.72rem;">${escaparHtmlChat(autor)}</div>
        <div class="text-white">${escaparHtmlChat(texto)}</div>
      </div>
    `;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

function escaparHtmlChat(texto) {
  const div = document.createElement('div');
  div.textContent = String(texto ?? '');
  return div.innerHTML;
}

async function cargarMensajesChat(solicitudId) {
  const box = document.getElementById('chatMensajesBox');
  if (!box) return;
  box.innerHTML = '<div class="text-center small text-secondary py-3"><span class="spinner-border spinner-border-sm me-2"></span>Cargando conversación...</div>';

  try {
    const resp = await fetch(`${MENSAJES_API}?solicitud_id=${encodeURIComponent(solicitudId)}`, {
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const data = await resp.json();
    if (!resp.ok || !data.success) {
      throw new Error(data.message || data.mensaje || 'No se pudo cargar el chat.');
    }

    const mensajes = Array.isArray(data.mensajes) ? data.mensajes : [];
    if (!mensajes.length) {
      box.innerHTML = '<p class="small text-secondary text-center mb-0">Aún no hay mensajes en esta solicitud.</p>';
      return;
    }
    pintarMensajesChat(box, mensajes);
  } catch (err) {
    box.innerHTML = `<div class="alert alert-danger small mb-0">${escaparHtmlChat(err.message || 'Error al cargar el chat.')}</div>`;
  }
}

async function cargarNotificaciones() {
  try {
    const resp = await fetch(`${NOTIF_API}?action=listar`, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.mensaje || 'No se pudieron cargar las notificaciones.');
    }

    const navUser = document.getElementById('navUserName');
    if (navUser && data.usuario?.nombre) {
      navUser.textContent = data.usuario.nombre;
    }

    todasNotificaciones = Array.isArray(data.notificaciones) ? data.notificaciones : [];
    actualizarContadoresUI();
    renderizarNotificaciones();
  } catch (err) {
    const lista = document.getElementById('listaNotificaciones');
    if (lista) {
      lista.innerHTML = `
        <div class="empty-notif-box">
          <i class="bi bi-exclamation-triangle fs-2 text-warning d-block mb-2"></i>
          <h2 class="h6 fw-bold text-white mb-1">No fue posible cargar las notificaciones</h2>
          <p class="small text-secondary mb-0">${err.message || 'Verifica tu sesión e intenta nuevamente.'}</p>
        </div>
      `;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#notifTabs .notif-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => seleccionarTab(btn.dataset.categoria));
  });

  const btnMarcarTodas = document.getElementById('btnMarcarTodas');
  if (btnMarcarTodas) {
    btnMarcarTodas.addEventListener('click', marcarTodasComoLeidas);
  }

  const btnLogoutMenu = document.getElementById('btnLogoutMenu');
  if (btnLogoutMenu && typeof window.cerrarSesion === 'function') {
    btnLogoutMenu.addEventListener('click', window.cerrarSesion);
  }

  const formChat = document.getElementById('formChatRapido');
  if (formChat) {
    formChat.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('inputMensajeChat');
      const texto = (input?.value || '').trim();
      if (!texto || !chatActivoId) return;

      const box = document.getElementById('chatMensajesBox');
      const submit = formChat.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const resp = await fetch(MENSAJES_API, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ solicitud_id: chatActivoId, contenido: texto })
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          throw new Error(data.message || data.mensaje || 'No se pudo enviar el mensaje.');
        }
        input.value = '';
        await cargarMensajesChat(chatActivoId);
      } catch (err) {
        if (box) {
          box.insertAdjacentHTML('afterbegin', `<div class="alert alert-danger small mb-2">${escaparHtmlChat(err.message || 'Error al enviar el mensaje.')}</div>`);
        }
      } finally {
        submit.disabled = false;
      }
    });
  }

  cargarNotificaciones();
});
