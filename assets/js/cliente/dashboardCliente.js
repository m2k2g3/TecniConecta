// assets/js/cliente/dashboardCliente.js

const DASHBOARD_ENDPOINTS = {
  session: '../../backend/controllers/AuthController.php?accion=sesion',
  summary: '../../backend/controllers/DashboardClienteController.php?action=resumen',
  requestDetail: '../../backend/controllers/DashboardClienteController.php?action=detalleSolicitud',
  messages: '../../backend/controllers/MensajesClienteController.php'
};

let allRequests = [];
let recommendedServices = [];
let esTecnicoLogueado = false;
let categoriaActiva = 'Todos';

let conversacionesChatCliente = [];
let solicitudChatActivaId = null;
let cargandoConversacionesChatCliente = false;

function escaparHtmlChat(texto) {
  const div = document.createElement('div');
  div.textContent = texto ?? '';
  return div.innerHTML;
}

function resolverAvatarCliente(urlFoto) {
  const ruta = String(urlFoto || '').trim();
  if (!ruta) return '';
  let url;
  if (/^(https?:|data:|blob:)/i.test(ruta)) {
    url = new URL(ruta);
  } else if (ruta.startsWith('/')) {
    url = new URL(ruta, window.location.origin);
  } else if (/^(\.\.\/|\.\/)/.test(ruta)) {
    url = new URL(ruta, window.location.href);
  } else {
    url = new URL(ruta, new URL('../../', window.location.href));
  }
  if (!/^data:|^blob:/i.test(url.protocol)) {
    url.searchParams.set('v', String(Date.now()));
  }
  return url.href;
}

function crearInsigniaColegaHTML() {
  return `
    <span class="badge-colega" title="Técnico acreditado: las cotizaciones entre colegas están deshabilitadas">
      <i class="bi bi-patch-check-fill"></i> Colega
    </span>
  `;
}

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CL';
  return parts.slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

function obtenerClaseCategoria(especialidad = '') {
  const categoria = String(especialidad)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (categoria.includes('plomer')) return 'tech-profile-card--plomeria';
  if (categoria.includes('electric')) return 'tech-profile-card--electricidad';
  if (categoria.includes('soporte') || categoria.includes('tecnic')) return 'tech-profile-card--soporte';
  if (categoria.includes('cerrajer')) return 'tech-profile-card--cerrajeria';
  if (categoria.includes('pintura') || categoria.includes('acabado')) return 'tech-profile-card--pintura';
  if (categoria.includes('refriger')) return 'tech-profile-card--refrigeracion';
  return 'tech-profile-card--general';
}

function obtenerRutaFotoTecnico(ruta = '') {
  const rutaNormalizada = String(ruta).trim();
  if (!rutaNormalizada) return '';
  if (/^https?:\/\//i.test(rutaNormalizada)) return rutaNormalizada;
  return `../../${rutaNormalizada.replace(/^\/+/, '')}`;
}

function formatearCOP(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0) return '$0 COP';
  return `$${numero.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  })} COP`;
}

function formatearCalificacion(valor, totalResenas) {
  if (valor === null || valor === undefined || String(valor).trim() === '') {
    return 'Sin calificaciones';
  }
  const promedio = Number(valor);
  const cantidad = Number(totalResenas) || 0;
  if (cantidad <= 0 || !Number.isFinite(promedio)) return 'Sin calificaciones';
  return `${promedio.toFixed(1)} / 5.0`;
}

function obtenerDatosUbicacion(item) {
  const tieneUbicacion = Number(item.tiene_ubicacion_fisica) === 1;
  const direccion = String(item.direccion_fisica || '').trim();
  return { tieneUbicacion, direccion };
}

function obtenerExperiencia(item) {
  const anosRaw = item.anos_experiencia;
  if (anosRaw === null || anosRaw === undefined || String(anosRaw).trim() === '') {
    return String(item.experiencia || '').trim() || 'Experiencia no especificada';
  }
  const anos = Number(anosRaw);
  if (Number.isFinite(anos) && anos >= 0) {
    return `${anos} ${anos === 1 ? 'año' : 'años'} exp.`;
  }
  return String(item.experiencia || '').trim() || 'Experiencia no especificada';
}

function aplicarModoColegaEnVista() {
  if (!esTecnicoLogueado) return;

  // 1. Actualizar indicador de sesión en la barra superior
  const roleBadge = document.querySelector('.client-badge');
  if (roleBadge) {
    roleBadge.className = 'badge-colega';
    roleBadge.innerHTML = '<i class="bi bi-patch-check-fill"></i> Colega Acreditado';
  }

  // 2. Mostrar aviso informativo para el técnico que navega el catálogo
  const bannerContainer = document.getElementById('colegaBannerContainer');
  if (bannerContainer) {
    bannerContainer.innerHTML = `
      <div class="colega-banner d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          ${crearInsigniaColegaHTML()}
          <div>
            <div class="fw-bold text-white small">Modo Catálogo para Profesionales</div>
            <div class="small" style="color: var(--text-muted-custom);">
              El sistema reconoció tu perfil de técnico acreditado. Los botones y modales de cotización están ocultos para evitar contrataciones entre colegas.
            </div>
          </div>
        </div>
        <a href="../tecnico/dashboard.html" class="btn btn-sm btn-outline-info rounded-pill px-3">
          <i class="bi bi-tools me-1"></i> Volver a Mi Panel de Técnico
        </a>
      </div>
    `;
  }

  // 3. Ocultar accesos a "Solicitar Servicio" / "Nueva solicitud" y posibles modales de cotización
  document.querySelectorAll('a[href*="cotizacion-rapida.html"]').forEach(el => {
    el.classList.add('d-none');
  });

  document.querySelectorAll('.tc-card').forEach(card => {
    const titulo = card.querySelector('h2');
    if (titulo && titulo.textContent.trim().toLowerCase() === 'solicitar servicio') {
      const link = card.querySelector('a.card-link');
      if (link) {
        link.outerHTML = crearInsigniaColegaHTML();
      }
    }
  });

  document.querySelectorAll('.modal').forEach(modalEl => {
    if (modalEl.id && /cotiz|quote|quickView/i.test(modalEl.id)) {
      modalEl.classList.add('d-none');
      modalEl.addEventListener('show.bs.modal', (ev) => ev.preventDefault());
    }
  });

  // 4. Reemplazar botones estáticos de "Cotizar" en tarjetas del catálogo por la insignia Colega
  const grid = document.getElementById('gridTecnicosAprobados');
  if (grid) {
    grid.querySelectorAll('button, a').forEach(el => {
      if (el.textContent.trim().toLowerCase().includes('cotizar')) {
        const contenedor = document.createElement('span');
        contenedor.innerHTML = crearInsigniaColegaHTML();
        el.replaceWith(contenedor.firstElementChild);
      }
    });
  }
}

function renderUserInfo(user) {
  if (!user) return;

  const rol = (user.rol || '').toLowerCase();
  esTecnicoLogueado = Boolean(user.es_tecnico) || rol === 'tecnico';

  const navUserName = document.querySelector('.user-pill span');
  if (navUserName && user.nombre) navUserName.textContent = user.nombre;

  actualizarAvatarDashboard(user.nombre, user.fotoPerfil);

  const welcomeTitle = document.querySelector('.welcome-banner h1');
  if (welcomeTitle && user.nombre) {
    welcomeTitle.textContent = `¡Hola, ${user.nombre}! 👋`;
  }

  const notifBadge = document.querySelector('.notif-badge');
  if (notifBadge && typeof user.notificaciones_no_leidas !== 'undefined') {
    notifBadge.textContent = user.notificaciones_no_leidas;
  }

  const pillCounter = document.querySelector('.subnav-pill .pill-counter');
  if (pillCounter && typeof user.notificaciones_no_leidas !== 'undefined') {
    pillCounter.textContent = user.notificaciones_no_leidas;
  }

  if (esTecnicoLogueado) {
    aplicarModoColegaEnVista();
  }
}

function actualizarAvatarDashboard(nombre, urlFoto) {
  const avatarCircle = document.querySelector('.avatar-circle');
  if (avatarCircle) {
    const initials = getInitials(nombre);
    const rutaFoto = resolverAvatarCliente(urlFoto);
    let img = avatarCircle.querySelector('img.avatar-client-photo');

    if (rutaFoto) {
      if (!img) {
        img = document.createElement('img');
        img.className = 'avatar-client-photo';
        avatarCircle.insertBefore(img, avatarCircle.querySelector('.avatar-status') || null);
      }
      img.alt = `Foto de perfil de ${nombre || 'cliente'}`;
      img.onerror = () => {
        img.remove();
        Array.from(avatarCircle.childNodes)
          .filter(node => node.nodeType === Node.TEXT_NODE)
          .forEach(node => node.remove());
        avatarCircle.insertBefore(
          document.createTextNode(initials),
          avatarCircle.querySelector('.avatar-status') || null
        );
      };
      Array.from(avatarCircle.childNodes)
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .forEach(node => node.remove());
      img.src = rutaFoto;
      const status = avatarCircle.querySelector('.avatar-status');
      avatarCircle.insertBefore(img, status || null);
      avatarCircle.dataset.initials = initials;
      if (status) status.style.display = '';
    } else {
      if (img) img.remove();
      Array.from(avatarCircle.childNodes)
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .forEach(node => node.remove());
      const status = avatarCircle.querySelector('.avatar-status');
      avatarCircle.insertBefore(document.createTextNode(initials), status || null);
    }
  }
}

function renderStats(stats = {}) {
  const statCards = document.querySelectorAll('.stat-mini-card');
  if (statCards.length >= 2) {
    const inProgressEl = statCards[0].querySelector('.fw-bold.fs-5');
    const completedEl = statCards[1].querySelector('.fw-bold.fs-5');
    if (inProgressEl && typeof stats.en_curso !== 'undefined') inProgressEl.textContent = stats.en_curso;
    if (completedEl && typeof stats.completados !== 'undefined') completedEl.textContent = stats.completados;
  }

  const historyLinks = document.querySelectorAll('a');
  historyLinks.forEach(link => {
    const text = link.textContent.trim();
    if (text.startsWith('Ver historial') && typeof stats.total_solicitudes !== 'undefined') {
      link.innerHTML = `Ver historial (${stats.total_solicitudes}) <i class="bi bi-arrow-right"></i>`;
    }
    if (text.startsWith('Ver todas') && typeof stats.total_solicitudes !== 'undefined') {
      link.innerHTML = `Ver todas (${stats.total_solicitudes}) <i class="bi bi-arrow-right"></i>`;
    }
  });
}

function renderRequestsTable(requests = []) {
  const tbody = document.querySelector('.tc-table tbody');
  if (!tbody) return;

  if (!requests.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-4 text-secondary">
          ${esTecnicoLogueado
            ? 'Estás en modo profesional (Colega). Gestiona tus trabajos desde el Panel de Técnico.'
            : 'Aún no tienes solicitudes registradas.'}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = requests.map(req => `
    <tr>
      <td class="fw-bold text-secondary">#${req.id}</td>
      <td>
        <div class="fw-semibold text-white">${escaparHtmlChat(req.servicio || '')}</div>
        <div class="small text-secondary" style="font-size: 0.75rem;">${escaparHtmlChat(req.direccion || '')}</div>
      </td>
      <td>${escaparHtmlChat(req.tecnico_asignado || 'Por asignar')}</td>
      <td>${escaparHtmlChat(req.fecha_programada || '')}</td>
      <td class="fw-bold text-info">${escaparHtmlChat(req.costo_estimado || '$0 COP')}</td>
      <td><span class="badge-status-pending"><i class="bi bi-hourglass-split me-1"></i>${escaparHtmlChat(req.estado || 'Solicitado')}</span></td>
      <td class="text-end">
        <button type="button" class="btn btn-tc-primary" data-request-id="${req.id}" onclick="handleRequestDetail(${req.id})">Ver detalle</button>
      </td>
    </tr>
  `).join('');
}

function renderRecommendedServices(services = []) {
  let grid = document.getElementById('gridTecnicosAprobados');
  if (!grid) {
    const section = document.querySelectorAll('section.mt-4.pt-2');
    const recSection = section.length >= 2 ? section[section.length - 1] : null;
    grid = recSection ? recSection.querySelector('.row.g-3') : null;
  }
  if (!grid) return;

  if (!services.length) {
    grid.innerHTML = `
      <div class="col-12">
        <div class="tc-empty-state">
          <i class="bi bi-search fs-3 text-info mb-2 d-block"></i>
          <div class="fw-semibold text-white">No hay técnicos disponibles para este filtro</div>
          <p class="small text-secondary mb-0">Prueba seleccionando otra categoría o limpia el buscador.</p>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = services.map(item => {
    const idTecnico = encodeURIComponent(item.id_tecnico || item.id);
    const nombreTecnico = String(item.nombre || item.tecnico || '');
    const categoriaTecnico = String(item.categoria || item.especialidad || '');
    const fotoTecnico = obtenerRutaFotoTecnico(item.avatar);
    const { tieneUbicacion, direccion } = obtenerDatosUbicacion(item);
    const cantidadResenas = Number(item.total_resenas) || 0;
    const textoCalificacion = formatearCalificacion(item.promedio_calificacion, cantidadResenas);
    const calificacionHTML = textoCalificacion !== 'Sin calificaciones'
      ? `<span class="tech-profile-rating"><i class="bi bi-star-fill"></i> ${escaparHtmlChat(textoCalificacion)} <span>(${cantidadResenas} ${cantidadResenas === 1 ? 'reseña' : 'reseñas'})</span></span>`
      : '<span class="tech-profile-rating tech-profile-rating--empty">Sin calificaciones</span>';
    const ubicacionHTML = tieneUbicacion
      ? `
        <div class="tech-profile-location">
          <span class="badge"><i class="bi bi-shop me-1"></i> Taller físico</span>
          ${direccion ? `<span class="small">${escaparHtmlChat(direccion)}</span>` : ''}
        </div>
      `
      : `
        <div class="tech-profile-location">
          <span class="badge"><i class="bi bi-house-door me-1"></i> Atención a domicilio</span>
        </div>
      `;
    const avatarHTML = fotoTecnico
      ? `
        <div class="tech-profile-avatar">
          <img src="${escaparHtmlChat(fotoTecnico)}" alt="Foto de ${escaparHtmlChat(nombreTecnico)}"
               onerror="this.hidden=true; this.nextElementSibling.hidden=false">
          <span hidden>${escaparHtmlChat(getInitials(nombreTecnico))}</span>
        </div>
      `
      : `<div class="tech-profile-avatar"><span>${escaparHtmlChat(getInitials(nombreTecnico))}</span></div>`;
    const accionCatalogo = esTecnicoLogueado
      ? crearInsigniaColegaHTML()
      : `
        <button type="button" class="btn btn-tc-icon" title="Ver ficha técnica pública" onclick="handleViewTechProfile(${item.id_tecnico || item.id})">
          <i class="bi bi-person-badge"></i>
        </button>
        <a href="cotizacion-rapida.html?tecnico=${idTecnico}" class="btn btn-tc-primary">
          Cotizar <i class="bi bi-arrow-right ms-1"></i>
        </a>
      `;

    const notasHtml = item.notas_cobro
      ? `<div class="mt-2 pt-2 border-top border-secondary border-opacity-25 small" style="color: #cbd5e1; font-size: 0.75rem;">
           <i class="bi bi-file-earmark-text text-info me-1"></i>${escaparHtmlChat(item.notas_cobro)}
         </div>`
      : '';

    return `
      <div class="col-md-6 col-lg-4">
        <article class="tc-card tech-profile-card ${obtenerClaseCategoria(categoriaTecnico)}">
          <div class="d-flex align-items-center gap-3 mb-3">
            ${avatarHTML}
            <div class="flex-grow-1 min-w-0">
              <span class="tech-tag">${escaparHtmlChat(categoriaTecnico)}</span>
              <h3 class="h6 fw-bold mb-1 mt-2">${escaparHtmlChat(nombreTecnico)}</h3>
              ${calificacionHTML}
              <div class="small text-secondary mt-1"><i class="bi bi-clock me-1"></i>${escaparHtmlChat(obtenerExperiencia(item))}</div>
            </div>
          </div>
          <div class="tech-profile-services small mb-3">
            ${escaparHtmlChat(item.descripcion || 'Servicios técnicos profesionales.')}
          </div>
          ${ubicacionHTML}
          <div class="small mb-2" style="color: #cbd5e1; font-size: 0.75rem;">
            <i class="bi bi-clock text-warning me-1"></i>Hora: <strong class="text-white">${escaparHtmlChat(item.tarifa_hora_rango || 'Por acordar')}</strong>
          </div>
          ${notasHtml}
          <hr class="border-secondary opacity-25 my-3">
          <div class="d-flex justify-content-between align-items-center gap-2">
            <div>
              <div class="tech-profile-price-label">VISITA DESDE</div>
              <div class="fw-bold">${escaparHtmlChat(formatearCOP(item.precio_base_visita))}</div>
            </div>
            <div class="d-flex align-items-center gap-2">
              ${accionCatalogo}
            </div>
          </div>
        </article>
      </div>
    `;
  }).join('');
}

function aplicarFiltrosCatalogo() {
  const searchInput = document.querySelector('.search-bar-custom');
  const term = searchInput ? searchInput.value.trim().toLowerCase() : '';

  const filteredRequests = term
    ? allRequests.filter(r =>
        (r.servicio || '').toLowerCase().includes(term) ||
        (r.tecnico_asignado || '').toLowerCase().includes(term) ||
        (r.direccion || '').toLowerCase().includes(term)
      )
    : allRequests;
  renderRequestsTable(filteredRequests);

  const filteredServices = recommendedServices.filter(s => {
    const coincideCategoria =
      categoriaActiva === 'Todos' ||
      (s.categoria || s.especialidad || '').toLowerCase() === categoriaActiva.toLowerCase();
    const coincideTexto =
      !term ||
      (s.categoria || s.especialidad || '').toLowerCase().includes(term) ||
      (s.nombre || s.tecnico || '').toLowerCase().includes(term) ||
      (s.descripcion || '').toLowerCase().includes(term) ||
      (s.direccion_fisica || '').toLowerCase().includes(term);
    return coincideCategoria && coincideTexto;
  });

  if (recommendedServices.length > 0) {
    renderRecommendedServices(filteredServices);
  }
}

/* =========================================================================
   CENTRO DE MENSAJES / CHAT DEL CLIENTE CON TÉCNICOS
   ========================================================================= */
function montarSeccionChatCliente() {
  const main = document.querySelector('main.container-xl');
  if (!main || document.getElementById('seccionChatCliente')) return;

  const seccion = document.createElement('section');
  seccion.id = 'seccionChatCliente';
  seccion.className = 'mt-4 pt-2';
  seccion.innerHTML = `
    <div class="tc-card" style="transform: none;">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 class="h6 fw-bold mb-1"><i class="bi bi-chat-dots-fill text-info me-2"></i>Mensajes con Técnicos</h2>
          <p class="small mb-0" style="color: var(--text-muted-custom);">
            Revisa y envía mensajes guardados en tus órdenes de servicio.
          </p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-info rounded-pill px-3" id="btnRecargarChatCliente">
          <i class="bi bi-arrow-clockwise me-1"></i> Actualizar
        </button>
      </div>

      <div id="alertaChatCliente"></div>

      <div class="row g-3">
        <div class="col-md-4">
          <div class="p-3 rounded-3 h-100" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
              <div class="small fw-bold text-white">Conversaciones</div>
              <a href="cotizacion-rapida.html" class="btn btn-sm btn-outline-info rounded-pill px-2 py-1" title="Solicitar un servicio para iniciar un chat">
                <i class="bi bi-plus-lg me-1"></i>Nuevo chat
              </a>
            </div>
            <input type="search"
                   id="buscadorConversacionesCliente"
                   class="form-control form-control-sm mb-2"
                   placeholder="Buscar técnico por nombre..."
                   aria-label="Buscar técnico por nombre">
            <div id="listaConversacionesCliente" class="d-flex flex-column gap-2">
              <p class="small text-secondary mb-0">Cargando conversaciones...</p>
            </div>
          </div>
        </div>

        <div class="col-md-8">
          <div class="p-3 rounded-3 h-100 d-flex flex-column justify-content-between" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
            <div>
              <div class="border-bottom border-secondary border-opacity-25 pb-2 mb-3">
                <div class="fw-bold text-white small" id="tituloChatCliente">Selecciona una orden</div>
                <div class="text-secondary" style="font-size: 0.75rem;" id="subtituloChatCliente"></div>
              </div>

              <div id="historialMensajesCliente" class="d-flex flex-column gap-2 mb-3 px-1" style="min-height: 220px; max-height: 320px; overflow-y: auto;">
                <p class="small text-secondary text-center my-auto py-4">No hay una conversación seleccionada.</p>
              </div>
            </div>

            <form id="formChatCliente" class="d-flex gap-2">
              <input type="text"
                     id="inputChatCliente"
                     class="form-control"
                     style="background-color: #162238; border-color: rgba(255,255,255,0.12); color: #fff;"
                     placeholder="Escribe un mensaje para el técnico..."
                     disabled
                     required>
              <button type="submit" class="btn btn-tc-primary px-4" id="btnEnviarChatCliente" disabled>
                <i class="bi bi-send-fill"></i>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `;

  main.appendChild(seccion);
  if (window.location.hash === '#seccionChatCliente') {
    window.requestAnimationFrame(() => {
      seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.getElementById('btnRecargarChatCliente')?.addEventListener('click', () => {
    cargarConversacionesChatCliente();
  });
  document.getElementById('buscadorConversacionesCliente')?.addEventListener('input', renderizarListaConversacionesCliente);

  document.getElementById('formChatCliente')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!solicitudChatActivaId) return;

    const input = document.getElementById('inputChatCliente');
    const btn = document.getElementById('btnEnviarChatCliente');
    const contenido = (input?.value || '').trim();
    if (!contenido) return;

    try {
      if (btn) btn.disabled = true;
      const res = await fetch(DASHBOARD_ENDPOINTS.messages, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solicitud_id: solicitudChatActivaId,
          contenido
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'No se pudo enviar el mensaje.');

      if (input) input.value = '';
      await cargarConversacionesChatCliente();
    } catch (err) {
      const alerta = document.getElementById('alertaChatCliente');
      if (alerta) {
        alerta.innerHTML = `<div class="alert alert-danger py-2 px-3 small mb-2">${escaparHtmlChat(err.message)}</div>`;
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function renderizarListaConversacionesCliente() {
  const listaEl = document.getElementById('listaConversacionesCliente');
  if (!listaEl) return;

  const normalizarTexto = texto => String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');
  const buscador = document.getElementById('buscadorConversacionesCliente');
  const termino = normalizarTexto(buscador?.value).trim();
  const conversacionesVisibles = conversacionesChatCliente.filter(conv =>
    normalizarTexto(conv.NombreTecnico).includes(termino)
  );

  if (!conversacionesVisibles.length) {
    const mensaje = conversacionesChatCliente.length
      ? 'No se encontraron técnicos con ese nombre.'
      : 'No tienes conversaciones activas. Solicita un servicio para iniciar un chat.';
    listaEl.innerHTML = `<p class="small text-secondary mb-0">${mensaje}</p>`;
    return;
  }

  listaEl.innerHTML = conversacionesVisibles.map(conv => {
    const activa = Number(conv.SolicitudId) === Number(solicitudChatActivaId);
    const estiloActiva = activa
      ? 'border-color: #00d2ff; background-color: rgba(0, 149, 255, 0.16);'
      : 'border-color: rgba(255,255,255,0.08); background-color: #0e172a;';

    return `
      <div class="p-2 rounded-3" data-chat-solicitud="${Number(conv.SolicitudId)}" style="cursor: pointer; border: 1px solid; ${estiloActiva}">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div class="min-w-0">
            <div class="fw-bold text-white small text-truncate">${escaparHtmlChat(conv.NombreTecnico)}</div>
            <div class="text-secondary text-truncate" style="font-size: 0.75rem;">${escaparHtmlChat(conv.DescripcionProblema)}</div>
          </div>
          <div class="d-flex align-items-center gap-1">
            ${Number(conv.MensajesNoLeidos) > 0
              ? `<span class="badge rounded-pill bg-danger" aria-label="${Number(conv.MensajesNoLeidos)} mensajes no leídos">${Number(conv.MensajesNoLeidos)}</span>`
              : ''}
            <span class="badge bg-info bg-opacity-25 text-info">#${Number(conv.SolicitudId)}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  listaEl.querySelectorAll('[data-chat-solicitud]:not(.d-none)').forEach(item => {
    item.addEventListener('click', () => {
      seleccionarConversacionChatCliente(Number(item.dataset.chatSolicitud));
    });
  });
}

async function seleccionarConversacionChatCliente(solicitudId) {
  solicitudChatActivaId = Number(solicitudId);
  renderizarListaConversacionesCliente();

  const conv = conversacionesChatCliente.find(c => Number(c.SolicitudId) === solicitudChatActivaId);
  const tituloEl = document.getElementById('tituloChatCliente');
  const subtituloEl = document.getElementById('subtituloChatCliente');
  const historialEl = document.getElementById('historialMensajesCliente');
  const inputEl = document.getElementById('inputChatCliente');
  const btnEl = document.getElementById('btnEnviarChatCliente');

  if (tituloEl && conv) {
    tituloEl.textContent = `Chat con ${conv.NombreTecnico} (Orden #${conv.SolicitudId})`;
  }
  if (subtituloEl && conv) {
    subtituloEl.textContent = conv.DescripcionProblema || '';
  }

  if (inputEl) inputEl.disabled = false;
  if (btnEl) btnEl.disabled = false;

  try {
    const res = await fetch(`${DASHBOARD_ENDPOINTS.messages}?solicitud_id=${encodeURIComponent(solicitudChatActivaId)}`, {
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'No se pudieron cargar los mensajes.');

    const mensajes = data.mensajes || [];
    if (!mensajes.length) {
      historialEl.innerHTML = `
        <p class="small text-secondary text-center my-auto py-4">Aún no hay mensajes en esta orden. Escribe el primero abajo.</p>
      `;
    } else {
      historialEl.innerHTML = mensajes.map(msg => {
        const esCliente = String(msg.RemitenteRol).toLowerCase() === 'cliente';
        const alineacion = esCliente
          ? 'align-self-end bg-primary text-white'
          : 'align-self-start bg-dark border border-secondary text-light';

        return `
          <div class="p-3 rounded-3 ${alineacion}" style="max-width: 78%;">
            <div class="small">${escaparHtmlChat(msg.Contenido)}</div>
            <div class="text-end mt-1" style="font-size: 10px; opacity: 0.75;">${escaparHtmlChat(msg.FechaEnvio || '')}</div>
          </div>
        `;
      }).join('');
      historialEl.scrollTop = historialEl.scrollHeight;
    }

    if (conv) {
      conv.MensajesNoLeidos = 0;
      renderizarListaConversacionesCliente();
    }
  } catch (err) {
    if (historialEl) {
      historialEl.innerHTML = `<div class="alert alert-danger small mb-0">${escaparHtmlChat(err.message)}</div>`;
    }
  }
}

async function cargarConversacionesChatCliente() {
  const listaEl = document.getElementById('listaConversacionesCliente');
  if (!listaEl || cargandoConversacionesChatCliente) return;
  cargandoConversacionesChatCliente = true;

  try {
    const res = await fetch(DASHBOARD_ENDPOINTS.messages, {
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'No se pudieron cargar las conversaciones.');

    conversacionesChatCliente = data.conversaciones || [];
    renderizarListaConversacionesCliente();

    if (conversacionesChatCliente.length > 0) {
      const idObjetivo = solicitudChatActivaId && conversacionesChatCliente.some(c => Number(c.SolicitudId) === Number(solicitudChatActivaId))
        ? Number(solicitudChatActivaId)
        : Number(conversacionesChatCliente[0].SolicitudId);
      await seleccionarConversacionChatCliente(idObjetivo);
    } else {
      solicitudChatActivaId = null;
      const tituloEl = document.getElementById('tituloChatCliente');
      const subtituloEl = document.getElementById('subtituloChatCliente');
      const historialEl = document.getElementById('historialMensajesCliente');
      const inputEl = document.getElementById('inputChatCliente');
      const btnEl = document.getElementById('btnEnviarChatCliente');

      if (tituloEl) tituloEl.textContent = 'Sin conversaciones disponibles';
      if (subtituloEl) subtituloEl.textContent = '';
      if (historialEl) {
        historialEl.innerHTML = `<p class="small text-secondary text-center my-auto py-4">Aún no tienes chats activos. Solicita un servicio para iniciar una conversación con un técnico.</p>`;
      }
      if (inputEl) inputEl.disabled = true;
      if (btnEl) btnEl.disabled = true;
    }
  } catch (err) {
    listaEl.innerHTML = `<div class="alert alert-danger small mb-0">${escaparHtmlChat(err.message)}</div>`;
  } finally {
    cargandoConversacionesChatCliente = false;
  }
}

window.handleRequestDetail = async function (requestId) {
  try {
    const res = await fetch(`${DASHBOARD_ENDPOINTS.requestDetail}&id=${encodeURIComponent(requestId)}`, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });
    if (!res.ok) return;
    const detail = await res.json();
    console.log('Detalle de solicitud:', detail);
  } catch (error) {
    console.error('Error al obtener detalle de solicitud:', error);
  }
};

function formatearCopFicha(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `$${num.toLocaleString('es-CO')} COP`;
}

function asegurarModalFichaTecnica() {
  if (document.getElementById('modalFichaTecnicaPublica')) return;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div class="modal fade" id="modalFichaTecnicaPublica" tabindex="-1" aria-labelledby="fichaTecnicaTitulo" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered modal-lg">
        <div class="modal-content bg-dark text-white border border-info border-opacity-50" style="background-color: #0e172a !important;">
          <div class="modal-header border-secondary border-opacity-25">
            <h5 class="modal-title fw-bold text-info" id="fichaTecnicaTitulo">
              <i class="bi bi-person-vcard-fill me-2"></i>Ficha Técnica Pública
            </h5>
            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Cerrar"></button>
          </div>
          <div class="modal-body" id="fichaTecnicaContenido"></div>
          <div class="modal-footer border-secondary border-opacity-25">
            <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cerrar</button>
            <a href="#" class="btn btn-tc-primary" id="fichaTecnicaCotizarBtn">
              Solicitar Cotización <i class="bi bi-arrow-right ms-1"></i>
            </a>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper.firstElementChild);
}

window.handleViewTechProfile = function (techId) {
  const tech = recommendedServices.find(t => Number(t.id_tecnico || t.id) === Number(techId));
  if (!tech) {
    if (!esTecnicoLogueado) {
      window.location.href = `cotizacion-rapida.html?tecnico=${encodeURIComponent(techId)}`;
    }
    return;
  }

  asegurarModalFichaTecnica();
  const bodyEl = document.getElementById('fichaTecnicaContenido');
  const btnCotizar = document.getElementById('fichaTecnicaCotizarBtn');

  const horaMinTxt = formatearCopFicha(tech.tarifa_hora_min) || 'No definida';
  const horaMaxTxt = formatearCopFicha(tech.tarifa_hora_max) || 'No definida';
  const calificacionFicha = formatearCalificacion(
    tech.promedio_calificacion,
    tech.total_resenas
  );
  const modalidadFicha = Number(tech.tiene_ubicacion_fisica) === 1
    ? 'Taller físico'
    : 'Atención a domicilio';
  const direccionFicha = String(tech.direccion_fisica || '').trim();

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
        <div>
          <span class="tech-tag">${escaparHtmlChat(tech.categoria || tech.especialidad || '')}</span>
          <h4 class="fw-bold text-white mt-2 mb-1">${escaparHtmlChat(tech.nombre || tech.tecnico || '')}</h4>
          <div class="small text-secondary">
            <span class="text-warning fw-semibold me-3">★ ${escaparHtmlChat(calificacionFicha)}</span>
            <span class="me-3"><i class="bi bi-award text-info me-1"></i>${escaparHtmlChat(obtenerExperiencia(tech))}</span>
            <span><i class="bi bi-geo-alt text-danger me-1"></i>${escaparHtmlChat(tech.ciudad || 'Duitama')}</span>
          </div>
        </div>
        <span class="badge bg-success bg-opacity-25 text-success border border-success px-3 py-2 rounded-pill">
          <i class="bi bi-patch-check-fill me-1"></i>Verificado
        </span>
      </div>

      <div class="p-3 rounded-3 mb-3" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
        <div class="small fw-bold text-info mb-1"><i class="bi bi-tools me-1"></i>Servicios Ofrecidos</div>
        <div class="small text-light">${escaparHtmlChat(tech.descripcion || 'Servicios técnicos profesionales.')}</div>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-md-4">
          <div class="p-3 rounded-3 h-100" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
            <div class="text-secondary" style="font-size: 11px;">Tarifa Base de Visita</div>
            <div class="fw-bold text-success fs-5">${escaparHtmlChat(formatearCOP(tech.precio_base_visita))}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="p-3 rounded-3 h-100" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
            <div class="text-secondary" style="font-size: 11px;">Tarifa Horaria Mínima</div>
            <div class="fw-bold text-info fs-5">${escaparHtmlChat(horaMinTxt)}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="p-3 rounded-3 h-100" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
            <div class="text-secondary" style="font-size: 11px;">Tarifa Horaria Máxima</div>
            <div class="fw-bold text-warning fs-5">${escaparHtmlChat(horaMaxTxt)}</div>
          </div>
        </div>
      </div>

      <div class="p-3 rounded-3 mb-3" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
        <div class="small fw-bold text-info mb-1"><i class="bi bi-building me-1"></i>Modalidad y Taller Físico</div>
        <div class="small text-white">${escaparHtmlChat(
          direccionFicha ? `${modalidadFicha}: ${direccionFicha}` : modalidadFicha
        )}</div>
      </div>

      <div class="p-3 rounded-3" style="background-color: #111c33; border: 1px solid rgba(255,255,255,0.08);">
        <div class="small fw-bold text-warning mb-1"><i class="bi bi-file-earmark-text me-1"></i>Notas y Condiciones de Cobro</div>
        <div class="small text-light">${escaparHtmlChat(tech.notas_cobro || 'Sin notas o condiciones adicionales registradas.')}</div>
      </div>
    `;
  }

  if (btnCotizar) {
    if (esTecnicoLogueado) {
      btnCotizar.classList.add('d-none');
    } else {
      btnCotizar.classList.remove('d-none');
      btnCotizar.href = `cotizacion-rapida.html?tecnico=${encodeURIComponent(tech.id_tecnico || tech.id)}`;
    }
  }

  const modalEl = document.getElementById('modalFichaTecnicaPublica');
  if (modalEl && window.bootstrap) {
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
};

function setupServiceSearch() {
  const searchInput = document.querySelector('.search-bar-custom');
  if (searchInput) {
    searchInput.addEventListener('input', aplicarFiltrosCatalogo);
  }

  const pillsContainer = document.getElementById('filtrosCategoriaPills');
  if (pillsContainer) {
    pillsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.tc-filter-pill');
      if (!btn) return;
      pillsContainer.querySelectorAll('.tc-filter-pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      categoriaActiva = btn.dataset.categoria || 'Todos';
      aplicarFiltrosCatalogo();
    });
  }
}

async function verificarRolDesdeSesion() {
  try {
    const res = await fetch(DASHBOARD_ENDPOINTS.session, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.ok && data.usuario) {
      renderUserInfo(data.usuario);
    }
  } catch (error) {
    console.error('No se pudo verificar la sesión actual:', error);
  }
}

async function loadDashboardData() {
  try {
    const response = await fetch(DASHBOARD_ENDPOINTS.summary, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) throw new Error('No se pudieron cargar las fichas de técnicos.');
    const data = await response.json();
    if (data.ok === false) throw new Error(data.mensaje || 'No se pudieron cargar las fichas de técnicos.');

    renderUserInfo(data.usuario);
    renderStats(data.estadisticas);

    allRequests = Array.isArray(data.solicitudes_recientes) ? data.solicitudes_recientes : [];
    renderRequestsTable(allRequests);

    recommendedServices = Array.isArray(data.servicios_recomendados) ? data.servicios_recomendados : [];
    aplicarFiltrosCatalogo();
    if (esTecnicoLogueado) aplicarModoColegaEnVista();
  } catch (error) {
    console.error('No se pudieron cargar los datos del panel:', error);
    const grid = document.getElementById('gridTecnicosAprobados');
    if (grid) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="tc-empty-state text-center small text-danger" role="alert">
            ${escaparHtmlChat(error.message || 'No se pudieron cargar las fichas de técnicos.')}
          </div>
        </div>
      `;
    }
  }
}

window.addEventListener('storage', event => {
  if (event.key !== 'tecni_avatar_url' || !event.newValue) return;
  const navUserName = document.querySelector('.user-pill span');
  actualizarAvatarDashboard(navUserName?.textContent || '', event.newValue);
});

document.addEventListener('DOMContentLoaded', async () => {
  montarSeccionChatCliente();
  setupServiceSearch();
  await verificarRolDesdeSesion();
  await loadDashboardData();
  await cargarConversacionesChatCliente();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') cargarConversacionesChatCliente();
  }, 15000);
});