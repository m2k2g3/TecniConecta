// assets/js/cliente/dashboardCliente.js

const DASHBOARD_ENDPOINTS = {
  session: '../../backend/controllers/AuthController.php?accion=sesion',
  summary: '../../backend/controllers/DashboardClienteController.php?action=resumen',
  requestDetail: '../../backend/controllers/DashboardClienteController.php?action=detalleSolicitud'
};

let allRequests = [];
let recommendedServices = [];
let esTecnicoLogueado = false;
let categoriaActiva = 'Todos';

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

  const avatarCircle = document.querySelector('.avatar-circle');
  if (avatarCircle && user.nombre) {
    const initials = getInitials(user.nombre);
    if (avatarCircle.childNodes.length > 0 && avatarCircle.childNodes[0].nodeType === Node.TEXT_NODE) {
      avatarCircle.childNodes[0].textContent = initials;
    } else {
      avatarCircle.insertAdjacentText('afterbegin', initials);
    }
  }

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
        <div class="fw-semibold text-white">${req.servicio || ''}</div>
        <div class="small text-secondary" style="font-size: 0.75rem;">${req.direccion || ''}</div>
      </td>
      <td>${req.tecnico_asignado || 'Por asignar'}</td>
      <td>${req.fecha_programada || ''}</td>
      <td class="fw-bold text-info">${req.costo_estimado || '$0 COP'}</td>
      <td><span class="badge-status-pending"><i class="bi bi-hourglass-split me-1"></i>${req.estado || 'Solicitado'}</span></td>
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
    const accionCatalogo = esTecnicoLogueado
      ? crearInsigniaColegaHTML()
      : `
        <button type="button" class="btn btn-tc-icon" title="Ver perfil" onclick="handleViewTechProfile(${item.id_tecnico || item.id})">
          <i class="bi bi-person-badge"></i>
        </button>
        <a href="cotizacion-rapida.html?tecnico=${idTecnico}" class="btn btn-tc-primary">
          Cotizar <i class="bi bi-arrow-right ms-1"></i>
        </a>
      `;

    return `
      <div class="col-md-6 col-lg-4">
        <div class="tc-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="tech-tag">${item.especialidad || ''}</span>
            <span class="small text-warning fw-semibold" style="font-size: 0.75rem;">★ ${item.calificacion || '0'} (${item.experiencia || ''})</span>
          </div>
          <h3 class="h6 fw-bold mb-1">${item.tecnico || ''}</h3>
          <p class="small mb-3" style="color: var(--text-muted-custom); font-size: 0.8rem;">
            ${item.descripcion || ''}
          </p>
          <hr class="border-secondary opacity-25 my-2">
          <div class="d-flex justify-content-between align-items-center pt-1">
            <div>
              <div style="font-size: 0.65rem; color: var(--text-muted-custom);">VISITA DESDE</div>
              <div class="fw-bold">${item.tarifa_visita || '$0 COP'}</div>
            </div>
            <div class="d-flex align-items-center gap-2">
              ${accionCatalogo}
            </div>
          </div>
        </div>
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
      (s.especialidad || '').toLowerCase() === categoriaActiva.toLowerCase();
    const coincideTexto =
      !term ||
      (s.especialidad || '').toLowerCase().includes(term) ||
      (s.tecnico || '').toLowerCase().includes(term) ||
      (s.descripcion || '').toLowerCase().includes(term);
    return coincideCategoria && coincideTexto;
  });

  if (recommendedServices.length > 0) {
    renderRecommendedServices(filteredServices);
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

window.handleViewTechProfile = function (techId) {
  if (esTecnicoLogueado) return;
  window.location.href = `cotizacion-rapida.html?tecnico=${encodeURIComponent(techId)}`;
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
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) return;
    const data = await response.json();
    if (data.ok === false) return;

    renderUserInfo(data.usuario);
    renderStats(data.estadisticas);

    allRequests = Array.isArray(data.solicitudes_recientes) ? data.solicitudes_recientes : [];
    renderRequestsTable(allRequests);

    recommendedServices = Array.isArray(data.servicios_recomendados) ? data.servicios_recomendados : [];
    if (recommendedServices.length > 0) {
      aplicarFiltrosCatalogo();
    } else if (esTecnicoLogueado) {
      aplicarModoColegaEnVista();
    }
  } catch (error) {
    console.error('No se pudieron cargar los datos del panel:', error);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  setupServiceSearch();
  await verificarRolDesdeSesion();
  await loadDashboardData();
});
