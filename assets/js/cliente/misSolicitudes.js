const MIS_SOLICITUDES_ENDPOINT = '../../backend/controllers/MisSolicitudesController.php?action=listar';

let requestsData = [];
let activeFilter = 'todas';
let searchTerm = '';

function renderUserHeader(user) {
  if (!user) return;

  const navUserName = document.querySelector('.user-pill span');
  if (navUserName && user.nombre) {
    navUserName.textContent = user.nombre;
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

function renderCounters(counters = {}) {
  const totalEl = document.getElementById('kpiTotal');
  const pendEl = document.getElementById('kpiPendientes');
  const cotEl = document.getElementById('kpiCotizadas');
  const procEl = document.getElementById('kpiEnProceso');

  if (totalEl && typeof counters.total !== 'undefined') totalEl.textContent = counters.total;
  if (pendEl && typeof counters.pendientes !== 'undefined') pendEl.textContent = counters.pendientes;
  if (cotEl && typeof counters.cotizadas !== 'undefined') cotEl.textContent = counters.cotizadas;
  if (procEl && typeof counters.en_proceso !== 'undefined') procEl.textContent = counters.en_proceso;
}

function matchesFilter(req, filter) {
  if (filter === 'todas') return true;
  const estado = (req.estado || '').toLowerCase().trim();
  const badge = (req.estado_revision || '').toLowerCase().trim();

  if (filter === 'pendientes') {
    return estado.includes('solicit') || estado.includes('pendient') || badge.includes('revisión') || badge.includes('revision');
  }
  if (filter === 'cotizadas') return estado.includes('cotiz');
  if (filter === 'en proceso') return estado.includes('proceso') || estado.includes('curso');
  if (filter === 'finalizadas') return estado.includes('finaliz') || estado.includes('complet');
  return true;
}

function renderRequests() {
  const container = document.getElementById('requestsListContainer');
  if (!container) return;

  const filtered = requestsData.filter(req => {
    const okFilter = matchesFilter(req, activeFilter);
    const term = searchTerm.trim().toLowerCase();
    if (!term) return okFilter;

    const hayCoincidencia =
      String(req.id || '').toLowerCase().includes(term) ||
      (req.titulo || '').toLowerCase().includes(term) ||
      (req.categoria || '').toLowerCase().includes(term) ||
      (req.profesional || '').toLowerCase().includes(term) ||
      (req.direccion || '').toLowerCase().includes(term);

    return okFilter && hayCoincidencia;
  });

  if (!filtered.length) {
    container.innerHTML = `
      <div class="request-item-card text-center py-4 text-muted-custom">
        No se encontraron solicitudes con ese filtro o búsqueda.
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(req => `
    <article class="request-item-card">
      <div class="row align-items-center gy-3">
        <div class="col-md-auto">
          <div class="request-thumb-wrap">
            <img src="${req.imagen || ''}" alt="${req.categoria || 'Servicio'}">
            <span class="request-id-badge">#${req.id}</span>
          </div>
        </div>

        <div class="col-md">
          <h2 class="h6 fw-bold mb-1">${req.titulo || req.categoria || ''}</h2>
          <p class="small text-muted-custom mb-2">
            ${req.descripcion || ''}
          </p>
          <div class="d-flex flex-wrap gap-4">
            <div>
              <div class="meta-item"><i class="bi bi-person text-info"></i> ${req.profesional || 'Por asignar'}</div>
              <div class="meta-sub">${req.metodo_pago || ''}</div>
            </div>
            <div>
              <div class="meta-item"><i class="bi bi-wrench text-info"></i> ${req.categoria || ''}</div>
              <div class="meta-sub">Categoría</div>
            </div>
            <div>
              <div class="meta-item"><i class="bi bi-geo-alt text-info"></i> ${req.modalidad || 'A Domicilio'}</div>
              <div class="meta-sub">${req.fecha_hora || ''}</div>
              <div class="meta-sub">${req.direccion || ''}</div>
            </div>
          </div>
        </div>

        <div class="col-md-auto text-md-end d-flex flex-column align-items-md-end gap-2">
          <span class="status-pill-top"><i class="bi bi-hourglass-split me-1"></i>${req.estado || 'Solicitado'}</span>
          <div>
            <div class="meta-sub"><i class="bi bi-cash-coin text-info me-1"></i>Presupuesto</div>
            <div class="budget-amount">${req.presupuesto || '$0 COP'}</div>
          </div>
          <div class="d-flex gap-2">
            <a href="#" class="btn btn-chat-outline"><i class="bi bi-chat-dots me-1"></i>Chatear</a>
            <button type="button" class="btn btn-review-amber"><i class="bi bi-hourglass-split me-1"></i>${req.estado_revision || 'En revisión'}</button>
          </div>
        </div>
      </div>
    </article>
  `).join('');
}

async function loadMisSolicitudes() {
  try {
    const response = await fetch(MIS_SOLICITUDES_ENDPOINT, {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) return;
    const data = await response.json();
    if (data.ok === false) return;

    renderUserHeader(data.usuario);
    renderCounters(data.contadores);
    requestsData = Array.isArray(data.solicitudes) ? data.solicitudes : [];
    renderRequests();
  } catch (error) {
    console.error('Error al cargar mis solicitudes:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#statusFilters .filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#statusFilters .filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter || 'todas';
      renderRequests();
    });
  });

  const searchInput = document.getElementById('searchRequestsInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchTerm = e.target.value;
      renderRequests();
    });
  }

  loadMisSolicitudes();
});