// assets/js/cliente/dashboardCliente.js

const DASHBOARD_ENDPOINTS = {
  summary: '../../backend/controllers/DashboardClienteController.php?action=resumen',
  requestDetail: '../../backend/controllers/DashboardClienteController.php?action=detalleSolicitud'
};

let allRequests = [];
let recommendedServices = [];
let categoriaActiva = 'Todos';
let textoBusqueda = '';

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

// Renderiza los técnicos aprobados o un mensaje instructivo si no hay resultados
function renderRecommendedServices(services = []) {
  const grid = document.getElementById('gridTecnicosAprobados');
  if (!grid) return;

  if (!services.length) {
    grid.innerHTML = `
      <div class="col-12">
        <div class="tc-empty-state">
          <i class="bi bi-search fs-2 text-info d-block mb-2"></i>
          <h3 class="h6 fw-bold text-white mb-2">No se encontraron técnicos con los criterios seleccionados</h3>
          <p class="small mb-3 mx-auto" style="color: #cbd5e1; max-width: 520px;">
            Intenta buscar con otro <strong>nombre</strong>, <strong>especialidad</strong> o <strong>ciudad</strong>, o selecciona la píldora <strong>"Todos"</strong> para ver todos los técnicos aprobados disponibles.
          </p>
          <button type="button" class="btn btn-info fw-bold text-dark rounded-pill px-4" onclick="limpiarFiltrosTecnicos()">
            <i class="bi bi-arrow-counterclockwise me-1"></i> Limpiar filtros y mostrar todos
          </button>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = services.map(item => `
    <div class="col-md-6 col-lg-4">
      <div class="tc-card">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="tech-tag">${item.categoria || item.especialidad || ''}</span>
          <span class="small text-warning fw-semibold" style="font-size: 0.75rem;">★ ${item.calificacion || '0'} (${item.experiencia || ''})</span>
        </div>
        <h3 class="h6 fw-bold mb-1">${item.tecnico || ''}</h3>
        <p class="small mb-1" style="color: #93c5fd; font-size: 0.75rem;">
          <i class="bi bi-geo-alt-fill me-1"></i>${item.ciudad || 'Duitama'}
          ${item.especialidad ? ` · ${item.especialidad}` : ''}
        </p>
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

// Lee las tarjetas iniciales del HTML como respaldo cuando no hay sesión PHP activa
function cargarTecnicosInicialesDesdeDOM() {
  const grid = document.getElementById('gridTecnicosAprobados');
  if (!grid) return [];

  const cards = Array.from(grid.querySelectorAll('.tc-card'));
  return cards.map((card, idx) => {
    const categoria = card.querySelector('.tech-tag')?.textContent?.trim() || '';
    const tecnico = card.querySelector('h3')?.textContent?.trim() || '';
    const descripcion = card.querySelector('p')?.textContent?.trim() || '';
    const califRaw = card.querySelector('.text-warning')?.textContent?.trim() || '';
    const tarifa = card.querySelector('.fw-bold:not(h3)')?.textContent?.trim() || '$0 COP';
    return {
      id: idx + 1,
      id_tecnico: idx + 1,
      categoria,
      especialidad: categoria,
      ciudad: 'Duitama',
      calificacion: califRaw.replace('★', '').split('(')[0].trim() || '4,8',
      experiencia: (califRaw.match(/\(([^)]+)\)/) || [])[1] || '',
      tecnico,
      descripcion,
      tarifa_visita: tarifa,
      aprobado: true
    };
  });
}

// Genera las píldoras de categoría en alto contraste dinámicamente según los técnicos aprobados
function renderCategoryPills(services = []) {
  const container = document.getElementById('filtrosCategoriaPills');
  if (!container || !services.length) return;

  const categorias = ['Todos', ...new Set(services.map(s => s.categoria || s.especialidad).filter(Boolean))];
  container.innerHTML = categorias.map(cat => `
    <button type="button"
            class="tc-filter-pill ${cat === categoriaActiva ? 'active' : ''}"
            data-categoria="${cat}">
      ${cat}
    </button>
  `).join('');

  bindCategoryPillEvents();
}

function bindCategoryPillEvents() {
  const container = document.getElementById('filtrosCategoriaPills');
  if (!container) return;

  container.querySelectorAll('.tc-filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      categoriaActiva = btn.dataset.categoria || 'Todos';
      container.querySelectorAll('.tc-filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      aplicarFiltrosTecnicos();
    });
  });
}

function aplicarFiltrosTecnicos() {
  const term = textoBusqueda.trim().toLowerCase();

  const filteredRequests = term
    ? allRequests.filter(r =>
        (r.servicio || '').toLowerCase().includes(term) ||
        (r.tecnico_asignado || '').toLowerCase().includes(term) ||
        (r.direccion || '').toLowerCase().includes(term)
      )
    : allRequests;
  renderRequestsTable(filteredRequests);

  const filteredServices = recommendedServices.filter(s => {
    if (s.aprobado === false) return false;
    const catItem = (s.categoria || s.especialidad || '').toLowerCase();
    const coincideCat = categoriaActiva === 'Todos' || catItem === categoriaActiva.toLowerCase();
    if (!coincideCat) return false;

    if (!term) return true;
    return (
      (s.tecnico || '').toLowerCase().includes(term) ||
      (s.especialidad || '').toLowerCase().includes(term) ||
      (s.categoria || '').toLowerCase().includes(term) ||
      (s.ciudad || '').toLowerCase().includes(term) ||
      (s.descripcion || '').toLowerCase().includes(term)
    );
  });

  renderRecommendedServices(filteredServices);
}

window.limpiarFiltrosTecnicos = function () {
  categoriaActiva = 'Todos';
  textoBusqueda = '';
  const searchInput = document.getElementById('inputBuscarTecnicos') || document.querySelector('.search-bar-custom');
  if (searchInput) searchInput.value = '';
  document.querySelectorAll('#filtrosCategoriaPills .tc-filter-pill').forEach(b => {
    b.classList.toggle('active', (b.dataset.categoria || '') === 'Todos');
  });
  aplicarFiltrosTecnicos();
};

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
  const searchInput = document.getElementById('inputBuscarTecnicos') || document.querySelector('.search-bar-custom');
  if (!searchInput) return;

  searchInput.addEventListener('input', (e) => {
    textoBusqueda = e.target.value || '';
    aplicarFiltrosTecnicos();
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

    if (Array.isArray(data.servicios_recomendados) && data.servicios_recomendados.length > 0) {
      recommendedServices = data.servicios_recomendados.filter(s => s.aprobado !== false);
      renderCategoryPills(recommendedServices);
      aplicarFiltrosTecnicos();
    }
  } catch (error) {
    console.error('No se pudieron cargar los datos del panel de cliente:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  recommendedServices = cargarTecnicosInicialesDesdeDOM();
  bindCategoryPillEvents();
  setupServiceSearch();
  loadDashboardData();
});