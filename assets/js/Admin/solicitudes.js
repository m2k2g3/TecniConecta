// assets/js/Admin/solicitudes.js

const ADMIN_REQUESTS_API = '../../backend/controllers/AdminSolicitudesController.php';
const AVAILABLE_STATUSES = ['Pendiente', 'Cotizado', 'Aceptado', 'En Camino', 'En Domicilio', 'EnProceso', 'Completado', 'Cancelado'];
const REQUEST_PAGE_SIZE = 10;

let requestsPage = 1;
let totalRequestPages = 1;
let requestSearchTimer;
let requestLoading = false;

function escapeRequestHTML(value) {
  const element = document.createElement('div');
  element.textContent = value ?? '';
  return element.innerHTML;
}

function formatCOP(value) {
  if (value === null || value === undefined || value === '') return 'Sin cotizar';
  return '$' + Number(value).toLocaleString('es-CO') + ' COP';
}

function formatRequestDate(value) {
  if (!value) return 'Sin fecha';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

function getStatusBadge(status = '') {
  const normalized = status.toLowerCase().trim();
  const styles = {
    cancelado: ['cancelado', 'bi-x-circle'],
    aceptado: ['aceptado', 'bi-check2-circle'],
    encamino: ['enproceso', 'bi-truck'],
    endomicilio: ['enproceso', 'bi-house-door'],
    enproceso: ['enproceso', 'bi-gear'],
    completado: ['completado', 'bi-check-circle-fill'],
    cotizado: ['pendiente', 'bi-receipt'],
    pendiente: ['pendiente', 'bi-hourglass-split']
  };
  const key = normalized.replace(/\s/g, '');
  const [cssStatus, icon] = styles[key] || styles.pendiente;
  return `<span class="estado-pill estado-${cssStatus}"><i class="bi ${icon}"></i>${escapeRequestHTML(status || 'Pendiente')}</span>`;
}

function showRequestsAlert(message = '', type = 'danger') {
  const container = document.getElementById('alertaSolicitudesAdmin');
  if (!container) return;
  container.replaceChildren();
  if (!message) return;
  const alert = document.createElement('div');
  alert.className = `alert alert-${type}`;
  alert.setAttribute('role', 'alert');
  alert.textContent = message;
  container.append(alert);
}

function getRequestFilters() {
  return {
    q: document.getElementById('buscarSolicitudInput')?.value.trim() || '',
    estado: document.getElementById('filtroEstadoSelect')?.value || 'todos',
    cliente: document.getElementById('filtroClienteInput')?.value.trim() || '',
    tipo_servicio: document.getElementById('filtroTipoServicio')?.value || '',
    fecha_desde: document.getElementById('filtroFechaDesde')?.value || '',
    fecha_hasta: document.getElementById('filtroFechaHasta')?.value || ''
  };
}

function updateRequestExportLink() {
  const link = document.getElementById('exportRequestsBtn');
  if (!link) return;
  link.href = `${ADMIN_REQUESTS_API}?${new URLSearchParams({ action: 'exportar', ...getRequestFilters() })}`;
}

function renderRequestPagination(data) {
  const list = document.getElementById('requestsPagination');
  const summary = document.getElementById('requestsPageSummary');
  const badge = document.getElementById('totalRegistrosBadge');
  if (!list || !summary) return;

  const total = Number(data.total || 0);
  requestsPage = Number(data.pagina || 1);
  totalRequestPages = Number(data.paginas || 1);
  const start = total ? (requestsPage - 1) * REQUEST_PAGE_SIZE + 1 : 0;
  const end = Math.min(requestsPage * REQUEST_PAGE_SIZE, total);
  summary.textContent = `Mostrando ${start}-${end} de ${total} órdenes`;
  if (badge) badge.textContent = `Total Registros: ${total}`;

  if (totalRequestPages <= 1) {
    list.replaceChildren();
    return;
  }
  const makeButton = (label, target, disabled, active = false) => `
    <li class="page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}">
      <button class="page-link" type="button" data-page="${target}" ${disabled ? 'disabled' : ''}>${label}</button>
    </li>`;
  const first = Math.max(1, Math.min(requestsPage - 2, totalRequestPages - 4));
  const last = Math.min(totalRequestPages, first + 4);
  list.innerHTML = makeButton('«', requestsPage - 1, requestsPage <= 1) +
    Array.from({ length: last - first + 1 }, (_, index) => {
      const current = first + index;
      return makeButton(current, current, false, current === requestsPage);
    }).join('') +
    makeButton('»', requestsPage + 1, requestsPage >= totalRequestPages);
}

function renderRequestsTable(items) {
  const tbody = document.getElementById('tbodySolicitudesAdmin');
  if (!tbody) return;
  if (!items.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-secondary">No se encontraron órdenes con estos filtros.</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(request => {
    const statusOptions = AVAILABLE_STATUSES.map(status =>
      `<option value="${status}" ${status.toLowerCase() === String(request.estado || '').toLowerCase() ? 'selected' : ''}>${status}</option>`
    ).join('');
    const canCancel = !['cancelado', 'completado'].includes(String(request.estado || '').toLowerCase());
    const clientSummary = [request.cliente_email, request.cliente_telefono].filter(Boolean).join(' · ');
    const modalityClass = String(request.modalidad || '').toLowerCase() === 'local' ? 'badge-mod-fisico' : 'badge-mod-domicilio';
    return `<tr>
      <td><strong class="text-white">#${Number(request.id)}</strong>
        <div class="small text-white-50">${escapeRequestHTML(formatRequestDate(request.fecha))}</div></td>
      <td><strong class="text-white">${escapeRequestHTML(request.cliente_nombre || 'Cliente')}</strong>
        <div class="small text-white-50">${escapeRequestHTML(clientSummary)}</div>
        <div class="small text-white-50"><i class="bi bi-geo-alt text-info me-1"></i>${escapeRequestHTML(request.direccion || request.cliente_ciudad || '')}</div>
        <span class="${modalityClass}">${escapeRequestHTML(request.modalidad || 'Domicilio')}</span></td>
      <td><div class="fw-semibold">${escapeRequestHTML(request.tecnico_nombre || 'Por asignar')}</div>
        <span class="badge-spec">${escapeRequestHTML(request.especialidad || '')}</span></td>
      <td><div class="text-truncate" style="max-width:220px" title="${escapeRequestHTML(request.problema || '')}">${escapeRequestHTML(request.problema || '')}</div></td>
      <td><div class="fw-bold text-white">${escapeRequestHTML(formatCOP(request.costo))}</div>
        <div class="small text-white-50"><i class="bi bi-credit-card me-1"></i>${escapeRequestHTML(request.metodo_pago || 'Pago no definido')}</div></td>
      <td>${getStatusBadge(request.estado)}</td>
      <td class="text-end"><div class="d-flex flex-wrap justify-content-end gap-2">
        <button type="button" class="btn btn-outline-info btn-sm" data-action="detail" data-id="${Number(request.id)}" aria-label="Ver detalle e historial de orden #${Number(request.id)}"><i class="bi bi-eye"></i></button>
        <select class="form-select form-select-sm tc-select w-auto" data-request-status="${Number(request.id)}" aria-label="Cambiar estado de orden #${Number(request.id)}">${statusOptions}</select>
        ${canCancel ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="cancel" data-id="${Number(request.id)}"><i class="bi bi-x-circle me-1"></i>Cancelar</button>` : ''}
      </div></td>
    </tr>`;
  }).join('');
}

async function loadAdminRequests(targetPage = requestsPage) {
  if (requestLoading) return;
  const filters = getRequestFilters();
  if (filters.fecha_desde && filters.fecha_hasta && filters.fecha_desde > filters.fecha_hasta) {
    showRequestsAlert('La fecha inicial no puede ser posterior a la fecha final.');
    return;
  }

  requestLoading = true;
  requestsPage = targetPage;
  updateRequestExportLink();
  try {
    const params = new URLSearchParams({ action: 'listar', page: String(requestsPage), per_page: String(REQUEST_PAGE_SIZE), ...filters });
    const response = await fetch(`${ADMIN_REQUESTS_API}?${params}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudieron cargar las órdenes.');
    renderRequestsTable(Array.isArray(data.solicitudes) ? data.solicitudes : []);
    renderRequestPagination(data.paginacion || {});
    showRequestsAlert('');
  } catch (error) {
    showRequestsAlert(error.message || 'No se pudieron cargar las órdenes.');
  } finally {
    requestLoading = false;
  }
}

function scheduleRequestSearch() {
  clearTimeout(requestSearchTimer);
  requestsPage = 1;
  requestSearchTimer = setTimeout(() => loadAdminRequests(1), 250);
}

async function changeRequestStatus(requestId, newStatus, observation = '') {
  const select = document.querySelector(`[data-request-status="${Number(requestId)}"]`);
  if (select) select.disabled = true;
  try {
    const response = await fetch(`${ADMIN_REQUESTS_API}?action=cambiarEstado`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id_solicitud: requestId, estado: newStatus, observacion: observation })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) throw new Error(result.mensaje || 'No se pudo actualizar la orden.');
    showRequestsAlert(result.mensaje, 'success');
    await loadAdminRequests(requestsPage);
  } catch (error) {
    showRequestsAlert(error.message || 'No se pudo actualizar el estado.');
    await loadAdminRequests(requestsPage);
  }
}

async function showRequestDetail(id) {
  const modal = document.getElementById('requestDetailModal');
  const body = document.getElementById('requestDetailBody');
  const title = document.getElementById('requestDetailTitle');
  const subtitle = document.getElementById('requestDetailSubtitle');
  body.innerHTML = '<div class="text-center py-4"><span class="spinner-border text-info" role="status"></span></div>';
  bootstrap.Modal.getOrCreateInstance(modal).show();

  try {
    const response = await fetch(`${ADMIN_REQUESTS_API}?action=detalle&id=${encodeURIComponent(id)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudo cargar el detalle.');
    const request = data.solicitud;
    const history = Array.isArray(data.historial) ? data.historial : [];
    title.textContent = `Orden #${Number(request.id)} · ${request.especialidad || 'Servicio'}`;
    subtitle.textContent = `${request.estado} · Creada ${formatRequestDate(request.fecha)}`;

    const fields = [
      ['Cliente', request.cliente_nombre], ['Correo', request.cliente_email], ['Teléfono', request.cliente_telefono],
      ['Ciudad', request.cliente_ciudad], ['Dirección del servicio', request.direccion],
      ['Tipo de servicio', request.modalidad], ['Estado', request.estado], ['Urgencia', request.urgencia],
      ['Técnico asignado', request.tecnico_nombre || 'Por asignar'], ['Correo técnico', request.tecnico_email],
      ['Servicio', request.especialidad], ['Costo estimado', formatCOP(request.costo)],
      ['Método de pago', request.metodo_pago], ['Fecha programada', formatRequestDate(request.fecha_programada)]
    ];
    body.innerHTML = `
      <div class="row g-3 mb-4">${fields.map(([label, value]) => `<div class="col-md-4"><div class="p-3 rounded border border-secondary h-100"><small class="text-white-50 d-block">${label}</small><strong>${escapeRequestHTML(value || 'No informado')}</strong></div></div>`).join('')}</div>
      <div class="p-3 rounded border border-secondary mb-4">
        <h3 class="h6 text-info">Problema reportado</h3><p class="mb-2">${escapeRequestHTML(request.problema || 'Sin descripción')}</p>
        <small class="text-white-50">Especificaciones: ${escapeRequestHTML(request.especificaciones || 'Sin especificaciones')}</small>
      </div>
      <h3 class="h6 fw-bold mb-3">Auditoría de cambios de estado</h3>
      <div class="table-responsive"><table class="table table-dark table-sm align-middle">
        <thead><tr><th>Fecha</th><th>Acción</th><th>Anterior</th><th>Nuevo</th><th>Actor</th><th>Detalle</th></tr></thead>
        <tbody>${history.length ? history.map(item => `<tr><td>${escapeRequestHTML(formatRequestDate(item.fecha))}</td><td>${escapeRequestHTML(item.accion || 'Cambio de estado')}</td><td>${escapeRequestHTML(item.estado_anterior || '—')}</td><td>${escapeRequestHTML(item.estado_nuevo)}</td><td>${escapeRequestHTML(item.administrador || 'Usuario')} <span class="text-white-50">(${escapeRequestHTML(item.rol || '')})</span></td><td>${escapeRequestHTML(item.observacion || '')}</td></tr>`).join('') : '<tr><td colspan="6" class="text-center text-white-50 py-3">Aún no hay cambios de estado registrados.</td></tr>'}</tbody>
      </table></div>`;
  } catch (error) {
    body.innerHTML = `<div class="alert alert-danger">${escapeRequestHTML(error.message)}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('formFiltroSolicitudes')?.addEventListener('submit', event => {
    event.preventDefault();
    loadAdminRequests(1);
  });
  document.getElementById('buscarSolicitudInput')?.addEventListener('input', scheduleRequestSearch);
  document.getElementById('filtroClienteInput')?.addEventListener('input', scheduleRequestSearch);
  ['filtroEstadoSelect', 'filtroTipoServicio', 'filtroFechaDesde', 'filtroFechaHasta'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => loadAdminRequests(1));
  });
  document.getElementById('limpiarFiltrosSolicitudes')?.addEventListener('click', () => {
    ['buscarSolicitudInput', 'filtroClienteInput', 'filtroFechaDesde', 'filtroFechaHasta'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.value = '';
    });
    document.getElementById('filtroEstadoSelect').value = 'todos';
    document.getElementById('filtroTipoServicio').value = '';
    loadAdminRequests(1);
  });
  document.getElementById('requestsPagination')?.addEventListener('click', event => {
    const button = event.target.closest('button[data-page]');
    if (button && !button.disabled) loadAdminRequests(Number(button.dataset.page));
  });
  document.getElementById('tbodySolicitudesAdmin')?.addEventListener('change', event => {
    const select = event.target.closest('select[data-request-status]');
    if (select) changeRequestStatus(Number(select.dataset.requestStatus), select.value);
  });
  document.getElementById('tbodySolicitudesAdmin')?.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = Number(button.dataset.id);
    if (button.dataset.action === 'detail') {
      showRequestDetail(id);
    } else if (button.dataset.action === 'cancel') {
      if (!window.confirm(`¿Confirmas cancelar la orden #${id}?`)) return;
      const observation = window.prompt('Motivo de cancelación (opcional):') || '';
      changeRequestStatus(id, 'Cancelado', observation.trim());
    }
  });

  loadAdminRequests(1);
});
