// assets/js/cliente/dashboardCliente.js

const DASHBOARD_ENDPOINTS = {
  summary: '../../backend/controllers/DashboardClienteController.php?action=resumen',
  requestDetail: '../../backend/controllers/DashboardClienteController.php?action=detalleSolicitud'
};

let allRequests = [];
let recommendedServices = [];

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CL';
  return parts.slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

function renderUserInfo(user) {
  if (!user) return;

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
          Aún no tienes solicitudes registradas.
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
  const section = document.querySelectorAll('section.mt-4.pt-2');
  const recSection = section.length >= 2 ? section[section.length - 1] : null;
  const grid = recSection ? recSection.querySelector('.row.g-3') : null;
  if (!grid || !services.length) return;

  grid.innerHTML = services.map(item => `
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
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-tc-icon" title="Ver perfil" onclick="handleViewTechProfile(${item.id_tecnico || item.id})"><i class="bi bi-person-badge"></i></button>
            <a href="cotizacion-rapida.html?tecnico=${encodeURIComponent(item.id_tecnico || item.id)}" class="btn btn-tc-primary">Cotizar <i class="bi bi-arrow-right ms-1"></i></a>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

window.handleRequestDetail = async function (requestId) {
  try {
    const res = await fetch(`${DASHBOARD_ENDPOINTS.requestDetail}&id=${encodeURIComponent(requestId)}`, {
      credentials: 'include',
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
  window.location.href = `cotizacion-rapida.html?tecnico=${encodeURIComponent(techId)}`;
};

function setupServiceSearch() {
  const searchInput = document.querySelector('.search-bar-custom');
  if (!searchInput) return;

  searchInput.addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();

    const filteredRequests = term
      ? allRequests.filter(r =>
          (r.servicio || '').toLowerCase().includes(term) ||
          (r.tecnico_asignado || '').toLowerCase().includes(term) ||
          (r.direccion || '').toLowerCase().includes(term)
        )
      : allRequests;
    renderRequestsTable(filteredRequests);

    const filteredServices = term
      ? recommendedServices.filter(s =>
          (s.especialidad || '').toLowerCase().includes(term) ||
          (s.tecnico || '').toLowerCase().includes(term) ||
          (s.descripcion || '').toLowerCase().includes(term)
        )
      : recommendedServices;
    renderRecommendedServices(filteredServices);
  });
}

async function loadDashboardData() {
  try {
    const response = await fetch(DASHBOARD_ENDPOINTS.summary, {
      credentials: 'include',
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
    renderRecommendedServices(recommendedServices);
  } catch (error) {
    console.error('No se pudieron cargar los datos del panel de cliente:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupServiceSearch();
  loadDashboardData();
});