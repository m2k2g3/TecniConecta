const MIS_SOLICITUDES_BASE = '../../backend/controllers/MisSolicitudesController.php';
const MIS_SOLICITUDES_ENDPOINT = `${MIS_SOLICITUDES_BASE}?action=listar`;
const MIS_SOLICITUDES_APROBAR_ENDPOINT = `${MIS_SOLICITUDES_BASE}?action=aprobar`;

let requestsData = [];
let activeFilter = 'todas';
let searchTerm = '';
let pendingApproveId = null;
let isApproving = false;
let highlightedHandled = false;

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function formatDateTime(raw) {
  if (!raw) return '';
  const normalized = String(raw).replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function injectDynamicStyles() {
  if (document.getElementById('misSolicitudesDynamicStyles')) return;
  const style = document.createElement('style');
  style.id = 'misSolicitudesDynamicStyles';
  style.textContent = `
    .status-pill-cotizado {
      background-color: rgba(0, 210, 255, 0.14);
      color: #38bdf8;
      border-color: rgba(0, 210, 255, 0.38);
    }
    .status-pill-aceptado {
      background-color: rgba(16, 185, 129, 0.16);
      color: #34d399;
      border-color: rgba(52, 211, 153, 0.4);
    }
    .status-pill-proceso {
      background-color: rgba(59, 130, 246, 0.16);
      color: #60a5fa;
      border-color: rgba(96, 165, 250, 0.4);
    }
    .status-pill-completado {
      background-color: rgba(34, 197, 94, 0.16);
      color: #4ade80;
      border-color: rgba(74, 222, 128, 0.4);
    }
    .status-pill-cancelado {
      background-color: rgba(239, 68, 68, 0.16);
      color: #f87171;
      border-color: rgba(248, 113, 113, 0.4);
    }
    .btn-approve-quote {
      background: linear-gradient(90deg, #10b981 0%, #059669 100%);
      border: 1px solid rgba(52, 211, 153, 0.55);
      color: #ffffff;
      font-size: 0.78rem;
      font-weight: 700;
      border-radius: 8px;
      padding: 0.42rem 0.95rem;
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.28);
      transition: all 0.2s ease;
    }
    .btn-approve-quote:hover:not(:disabled) {
      background: linear-gradient(90deg, #34d399 0%, #10b981 100%);
      color: #04101f;
      box-shadow: 0 0 18px rgba(52, 211, 153, 0.45);
    }
    .btn-approved-state {
      background-color: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.4);
      color: #34d399;
      font-size: 0.76rem;
      font-weight: 600;
      border-radius: 8px;
      padding: 0.38rem 0.85rem;
      opacity: 0.95;
    }
    .btn-review-amber:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }
    .request-item-card.highlighted-request {
      border-color: #00d2ff;
      box-shadow: 0 0 22px rgba(0, 210, 255, 0.22);
    }
    .history-timeline-box {
      margin-top: 0.9rem;
      padding: 0.75rem 0.95rem;
      border-radius: 10px;
      background-color: rgba(9, 17, 34, 0.72);
      border: 1px solid rgba(52, 211, 153, 0.22);
    }
    .history-entry + .history-entry {
      margin-top: 0.55rem;
      padding-top: 0.55rem;
      border-top: 1px dashed rgba(255, 255, 255, 0.08);
    }
  `;
  document.head.appendChild(style);
}

function ensureFeedbackAndModalElements() {
  const listContainer = document.getElementById('requestsListContainer');
  if (listContainer && !document.getElementById('solicitudesAlertContainer')) {
    const alertDiv = document.createElement('div');
    alertDiv.id = 'solicitudesAlertContainer';
    listContainer.parentNode.insertBefore(alertDiv, listContainer);
  }

  if (!document.getElementById('modalAprobarCotizacion')) {
    const modalWrapper = document.createElement('div');
    modalWrapper.innerHTML = `
      <div class="modal fade" id="modalAprobarCotizacion" tabindex="-1" aria-labelledby="modalAprobarCotizacionLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content bg-dark text-white border border-info border-opacity-50" style="background-color: #0e172a !important;">
            <div class="modal-header border-bottom border-secondary border-opacity-25">
              <h5 class="modal-title fw-bold text-info" id="modalAprobarCotizacionLabel">
                <i class="bi bi-check2-circle me-2 text-success"></i>Aprobar y Contratar Cotización
              </h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Cerrar"></button>
            </div>
            <div class="modal-body">
              <p class="small text-light opacity-75 mb-3">
                Revisa los detalles de la cotización antes de autorizar la ejecución del servicio:
              </p>
              <div class="p-3 rounded-3 mb-3" style="background-color: #091122; border: 1px solid rgba(255,255,255,0.08);">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <span class="badge bg-info bg-opacity-25 text-info" id="modalAprobarId">#0</span>
                  <strong class="fs-5 text-success" id="modalAprobarMonto">$0 COP</strong>
                </div>
                <div class="small text-white fw-semibold mb-1" id="modalAprobarServicio">Servicio</div>
                <div class="small text-secondary mb-1">
                  <i class="bi bi-person-badge text-info me-1"></i>Técnico: <span class="text-light" id="modalAprobarTecnico">-</span>
                </div>
                <div class="small text-secondary mb-1">
                  <i class="bi bi-geo-alt text-info me-1"></i>Modalidad y lugar: <span class="text-light" id="modalAprobarLugar">-</span>
                </div>
                <div class="small text-secondary" id="modalAprobarDetalleWrap">
                  <i class="bi bi-file-text text-info me-1"></i>Detalle: <span class="text-light" id="modalAprobarDetalle">-</span>
                </div>
              </div>
              <div class="alert alert-info py-2 px-3 small mb-0" style="background-color: rgba(0, 149, 255, 0.12); border-color: rgba(0, 210, 255, 0.3); color: #bae6fd;">
                <i class="bi bi-bell-fill me-1"></i>
                Al confirmar, la solicitud pasará a estado <strong>Aceptado</strong>, se notificará al técnico para proceder con la visita o trabajo y se registrará en el historial.
              </div>
            </div>
            <div class="modal-footer border-top border-secondary border-opacity-25">
              <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancelar</button>
              <button type="button" class="btn btn-approve-quote px-4" id="btnConfirmarAprobacion">
                <i class="bi bi-check-lg me-1"></i>Confirmar y Contratar
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalWrapper.firstElementChild);

    const confirmBtn = document.getElementById('btnConfirmarAprobacion');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', confirmarAprobacionCotizacion);
    }
  }
}

function showAlert(mensaje, tipo = 'success') {
  ensureFeedbackAndModalElements();
  const container = document.getElementById('solicitudesAlertContainer');
  if (!container) return;

  const iconClass = tipo === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill';
  container.innerHTML = `
    <div class="alert alert-${tipo} alert-dismissible fade show py-2 px-3 small mb-3 d-flex align-items-center gap-2" role="alert">
      <i class="bi ${iconClass} fs-6"></i>
      <div class="flex-grow-1">${escapeHtml(mensaje)}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;
}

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

  if (filter === 'pendientes') {
    return estado === 'pendiente' || estado.includes('solicit') || estado.includes('pendient');
  }
  if (filter === 'cotizadas') {
    return estado === 'cotizado' || estado.includes('cotiz');
  }
  if (filter === 'en proceso') {
    return estado === 'aceptado' || estado.includes('acept') || estado.includes('proceso') || estado.includes('curso');
  }
  if (filter === 'finalizadas') {
    return estado.includes('finaliz') || estado.includes('complet');
  }
  return true;
}

function getStatusPillMeta(estadoRaw) {
  const estado = String(estadoRaw || 'Pendiente').trim();
  const lower = estado.toLowerCase();

  if (lower === 'cotizado') {
    return { cls: 'status-pill-cotizado', icon: 'bi-tag-fill', label: 'Cotizado' };
  }
  if (lower === 'aceptado') {
    return { cls: 'status-pill-aceptado', icon: 'bi-check2-circle', label: 'Aceptado' };
  }
  if (lower === 'enproceso' || lower === 'en proceso') {
    return { cls: 'status-pill-proceso', icon: 'bi-gear-wide-connected', label: 'En proceso' };
  }
  if (lower === 'completado') {
    return { cls: 'status-pill-completado', icon: 'bi-patch-check-fill', label: 'Completado' };
  }
  if (lower === 'cancelado') {
    return { cls: 'status-pill-cancelado', icon: 'bi-x-circle', label: 'Cancelado' };
  }
  return { cls: '', icon: 'bi-hourglass-split', label: estado || 'Pendiente' };
}

function renderActionButton(req) {
  const estadoLower = String(req.estado || '').trim().toLowerCase();

  if (estadoLower === 'cotizado' || req.puede_aprobar === true) {
    return `
      <button type="button" class="btn btn-approve-quote" data-approve-id="${Number(req.id)}">
        <i class="bi bi-check2-circle me-1"></i>Aprobar cotización
      </button>
    `;
  }

  if (estadoLower === 'aceptado') {
    return `
      <button type="button" class="btn btn-approved-state" disabled>
        <i class="bi bi-patch-check-fill me-1"></i>Cotización aceptada
      </button>
    `;
  }

  const label = req.estado_revision || 'En revisión';
  const icon = estadoLower === 'completado'
    ? 'bi-check-circle'
    : (estadoLower === 'cancelado' ? 'bi-x-circle' : 'bi-hourglass-split');

  return `
    <button type="button" class="btn btn-review-amber" disabled title="Disponible cuando la solicitud esté en estado Cotizado">
      <i class="bi ${icon} me-1"></i>${escapeHtml(label)}
    </button>
  `;
}

function renderHistoryBlock(req) {
  const historial = Array.isArray(req.historial) ? req.historial : [];
  if (!historial.length) return '';

  const entriesHtml = historial.map(item => {
    const transicion = (item.estado_anterior && item.estado_nuevo)
      ? `<span class="badge bg-success bg-opacity-25 text-success border border-success border-opacity-25">${escapeHtml(item.estado_anterior)} → ${escapeHtml(item.estado_nuevo)}</span>`
      : '';

    return `
      <div class="history-entry">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="small fw-semibold text-white">
              <i class="bi bi-clock-history text-success me-1"></i>${escapeHtml(item.accion || 'Confirmación')}
            </span>
            ${transicion}
          </div>
          <span class="meta-sub">${escapeHtml(formatDateTime(item.fecha))}</span>
        </div>
        ${item.detalle ? `<div class="meta-sub text-light opacity-75">${escapeHtml(item.detalle)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div class="history-timeline-box">
      <div class="small fw-bold text-info mb-2">
        <i class="bi bi-journal-check me-1"></i>Historial de confirmaciones
      </div>
      ${entriesHtml}
    </div>
  `;
}

function abrirModalAprobacion(solicitudId) {
  const req = requestsData.find(item => Number(item.id) === Number(solicitudId));
  if (!req) return;

  const estadoLower = String(req.estado || '').trim().toLowerCase();
  if (estadoLower !== 'cotizado' && req.puede_aprobar !== true) {
    showAlert('Solo puedes aprobar solicitudes que se encuentren en estado Cotizado.', 'warning');
    return;
  }

  pendingApproveId = Number(req.id);
  ensureFeedbackAndModalElements();

  const idEl = document.getElementById('modalAprobarId');
  const montoEl = document.getElementById('modalAprobarMonto');
  const servEl = document.getElementById('modalAprobarServicio');
  const tecEl = document.getElementById('modalAprobarTecnico');
  const lugarEl = document.getElementById('modalAprobarLugar');
  const detEl = document.getElementById('modalAprobarDetalle');

  if (idEl) idEl.textContent = `#${req.id}`;
  if (montoEl) montoEl.textContent = req.presupuesto || '$0 COP';
  if (servEl) servEl.textContent = `${req.titulo || req.categoria || 'Servicio Técnico'} — ${req.descripcion || ''}`;
  if (tecEl) tecEl.textContent = req.profesional || 'Técnico asignado';
  if (lugarEl) lugarEl.textContent = [req.modalidad, req.direccion].filter(Boolean).join(' · ') || 'Por acordar';
  if (detEl) detEl.textContent = req.especificaciones || 'Cotización lista para autorización';

  const modalEl = document.getElementById('modalAprobarCotizacion');
  if (modalEl && window.bootstrap) {
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
  }
}

async function confirmarAprobacionCotizacion() {
  if (!pendingApproveId || isApproving) return;

  const confirmBtn = document.getElementById('btnConfirmarAprobacion');
  isApproving = true;
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Confirmando...';
  }

  try {
    const response = await fetch(MIS_SOLICITUDES_APROBAR_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ solicitud_id: pendingApproveId })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.mensaje || 'No se pudo aprobar la cotización.');
    }

    const modalEl = document.getElementById('modalAprobarCotizacion');
    if (modalEl && window.bootstrap) {
      bootstrap.Modal.getInstance(modalEl)?.hide();
    }

    showAlert(data.mensaje || 'Cotización aprobada correctamente.', 'success');
    pendingApproveId = null;
    await loadMisSolicitudes();
  } catch (error) {
    showAlert(error.message || 'Ocurrió un error al aprobar la cotización.', 'danger');
  } finally {
    isApproving = false;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = '<i class="bi bi-check-lg me-1"></i>Confirmar y Contratar';
    }
  }
}

function renderRequests() {
  const container = document.getElementById('requestsListContainer');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const targetSolicitudId = Number(params.get('solicitud') || 0);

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

  container.innerHTML = filtered.map(req => {
    const statusMeta = getStatusPillMeta(req.estado);
    const isHighlighted = targetSolicitudId > 0 && Number(req.id) === targetSolicitudId;

    return `
      <article class="request-item-card ${isHighlighted ? 'highlighted-request' : ''}" data-solicitud-id="${Number(req.id)}">
        <div class="row align-items-center gy-3">
          <div class="col-md-auto">
            <div class="request-thumb-wrap">
              <img src="${escapeHtml(req.imagen || '')}" alt="${escapeHtml(req.categoria || 'Servicio')}">
              <span class="request-id-badge">#${Number(req.id)}</span>
            </div>
          </div>

          <div class="col-md">
            <h2 class="h6 fw-bold mb-1">${escapeHtml(req.titulo || req.categoria || '')}</h2>
            <p class="small text-muted-custom mb-2">
              ${escapeHtml(req.descripcion || '')}
            </p>
            ${req.especificaciones ? `<p class="meta-sub mb-2"><i class="bi bi-sliders text-info me-1"></i>${escapeHtml(req.especificaciones)}</p>` : ''}
            <div class="d-flex flex-wrap gap-4">
              <div>
                <div class="meta-item"><i class="bi bi-person text-info"></i> ${escapeHtml(req.profesional || 'Por asignar')}</div>
                <div class="meta-sub">${escapeHtml(req.metodo_pago || '')}</div>
              </div>
              <div>
                <div class="meta-item"><i class="bi bi-wrench text-info"></i> ${escapeHtml(req.categoria || '')}</div>
                <div class="meta-sub">Categoría</div>
              </div>
              <div>
                <div class="meta-item"><i class="bi bi-geo-alt text-info"></i> ${escapeHtml(req.modalidad || 'A Domicilio')}</div>
                <div class="meta-sub">${escapeHtml(req.fecha_hora || '')}</div>
                <div class="meta-sub">${escapeHtml(req.direccion || '')}</div>
              </div>
            </div>
          </div>

          <div class="col-md-auto text-md-end d-flex flex-column align-items-md-end gap-2">
            <span class="status-pill-top ${statusMeta.cls}"><i class="bi ${statusMeta.icon} me-1"></i>${escapeHtml(statusMeta.label)}</span>
            <div>
              <div class="meta-sub"><i class="bi bi-cash-coin text-info me-1"></i>Presupuesto</div>
              <div class="budget-amount">${escapeHtml(req.presupuesto || '$0 COP')}</div>
            </div>
            <div class="d-flex flex-wrap justify-content-md-end gap-2">
              <a href="dashboardCliente.html#seccionChatCliente" class="btn btn-chat-outline"><i class="bi bi-chat-dots me-1"></i>Chatear</a>
              ${renderActionButton(req)}
            </div>
          </div>
        </div>
        ${renderHistoryBlock(req)}
      </article>
    `;
  }).join('');

  container.querySelectorAll('[data-approve-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      abrirModalAprobacion(Number(btn.dataset.approveId));
    });
  });

  if (targetSolicitudId > 0 && !highlightedHandled) {
    const targetCard = container.querySelector(`[data-solicitud-id="${targetSolicitudId}"]`);
    if (targetCard) {
      highlightedHandled = true;
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}

async function loadMisSolicitudes() {
  try {
    const response = await fetch(MIS_SOLICITUDES_ENDPOINT, {
      credentials: 'same-origin',
      cache: 'no-store',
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
    showAlert('No se pudieron cargar tus solicitudes en este momento.', 'danger');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  injectDynamicStyles();
  ensureFeedbackAndModalElements();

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