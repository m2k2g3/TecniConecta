// assets/js/admin/solicitudes.js

const ADMIN_REQUESTS_ENDPOINTS = {
  list: '../../backend/controllers/AdminSolicitudesController.php?action=listar',
  updateStatus: '../../backend/controllers/AdminSolicitudesController.php?action=cambiarEstado'
};

const AVAILABLE_STATUSES = [
  'Pendiente',
  'Cotizado',
  'Aceptado',
  'EnProceso',
  'Completado',
  'Cancelado'
];

let requestsList = [];

function formatCOP(value) {
  const num = Number(value || 0);
  return '$' + num.toLocaleString('es-CO');
}

function getStatusBadge(status = '') {
  const normalized = status.toLowerCase().trim();

  if (normalized.includes('cancel')) {
    return `<span class="status-pill st-cancelado"><i class="bi bi-x-circle"></i>Cancelado</span>`;
  }
  if (normalized.includes('acept')) {
    return `<span class="status-pill st-aceptado"><i class="bi bi-check2-circle"></i>Aceptado</span>`;
  }
  if (normalized.includes('domicilio') || normalized.includes('proceso')) {
    return `<span class="status-pill st-domicilio"><i class="bi bi-truck"></i>${status}</span>`;
  }
  if (normalized.includes('complet') || normalized.includes('finaliz')) {
    return `<span class="status-pill st-completado"><i class="bi bi-check-circle-fill"></i>Completado</span>`;
  }
  return `<span class="status-pill st-solicitado"><i class="bi bi-hourglass-split"></i>${status || 'Solicitado'}</span>`;
}

function getModalityBadge(modality = '') {
  const normalized = modality.toLowerCase().trim();
  if (normalized.includes('físico') || normalized.includes('fisico') || normalized.includes('taller') || normalized.includes('punto')) {
    return `<span class="badge-mod-shop"><i class="bi bi-shop me-1"></i>${modality}</span>`;
  }
  return `<span class="badge-mod-home"><i class="bi bi-house-door me-1"></i>${modality || 'A Domicilio'}</span>`;
}

function renderAdminHeader(admin) {
  if (!admin || !admin.nombre) return;
  const navName = document.getElementById('adminNombreTop');
  if (navName) navName.textContent = admin.nombre;
}

function renderRequestsTable(items) {
  const tbody = document.getElementById('tbodySolicitudesAdmin');
  const totalBadge = document.getElementById('totalRegistrosBadge');

  if (totalBadge) {
    totalBadge.textContent = `Total Registros: ${items.length}`;
  }

  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-4 text-muted-custom">
          No se encontraron solicitudes con los criterios ingresados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map(req => {
    const optionsHtml = AVAILABLE_STATUSES.map(st => {
      const selected = (req.estado || '').toLowerCase() === st.toLowerCase() ? 'selected' : '';
      return `<option value="${st}" ${selected}>${st}</option>`;
    }).join('');

    return `
      <tr>
        <td>
          <div class="fw-bold text-white">#${req.id}</div>
          <div class="small text-muted-custom">${req.fecha_formateada || req.fecha || ''}</div>
          <div class="small text-muted-custom">${req.hora_formateada || req.hora || ''}</div>
        </td>

        <td>
          <div class="fw-bold text-white">${req.cliente_nombre || ''}</div>
          <div class="small text-muted-custom">
            <i class="bi bi-geo-alt text-info me-1"></i>${req.direccion || ''}
          </div>
          ${getModalityBadge(req.modalidad)}
        </td>

        <td>
          <div class="fw-semibold text-white">${req.tecnico_nombre || 'Por asignar'}</div>
          <span class="badge-specialty">${req.especialidad || ''}</span>
        </td>

        <td>
          <div class="text-truncate" style="max-width: 220px;" title="${req.problema || ''}">
            ${req.problema || ''}
          </div>
        </td>

        <td>
          <div class="fw-bold text-white">${formatCOP(req.costo)}</div>
          <div class="small text-muted-custom">
            <i class="bi bi-credit-card me-1"></i>${req.metodo_pago || ''}
          </div>
        </td>

        <td>
          ${getStatusBadge(req.estado)}
        </td>

        <td class="text-end">
          <select class="form-select form-select-sm tc-select d-inline-block w-auto"
                  data-request-status="${Number(req.id)}"
                  aria-label="Cambiar estado de solicitud #${req.id}"
                  onchange="changeRequestStatus(${req.id}, this.value)">
            ${optionsHtml}
          </select>
        </td>
      </tr>
    `;
  }).join('');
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

function applyRequestsFilters() {
  const query = (document.getElementById('buscarSolicitudInput')?.value || '').trim().toLowerCase();
  const statusFilter = (document.getElementById('filtroEstadoSelect')?.value || '').trim().toLowerCase();

  const filtered = requestsList.filter(req => {
    const matchesQuery = !query ||
      String(req.id || '').toLowerCase().includes(query) ||
      (req.cliente_nombre || '').toLowerCase().includes(query) ||
      (req.direccion || '').toLowerCase().includes(query) ||
      (req.tecnico_nombre || '').toLowerCase().includes(query) ||
      (req.especialidad || '').toLowerCase().includes(query) ||
      (req.problema || '').toLowerCase().includes(query);

    const matchesStatus = !statusFilter ||
      statusFilter === 'todos' ||
      (req.estado || '').toLowerCase().trim() === statusFilter;

    return matchesQuery && matchesStatus;
  });

  renderRequestsTable(filtered);
}

window.changeRequestStatus = async function (requestId, newStatus) {
  const statusSelect = document.querySelector(`[data-request-status="${Number(requestId)}"]`);
  const previousStatus = requestsList.find((request) => Number(request.id) === Number(requestId))?.estado;
  if (statusSelect) statusSelect.disabled = true;

  try {
    const response = await fetch(ADMIN_REQUESTS_ENDPOINTS.updateStatus, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id_solicitud: requestId,
        estado: newStatus
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) {
      throw new Error(result.mensaje || 'No se pudo actualizar el estado de la solicitud');
    }

    requestsList = requestsList.map(r =>
      Number(r.id) === Number(requestId)
        ? { ...r, estado: newStatus }
        : r
    );
    applyRequestsFilters();
    showRequestsAlert('Estado de la solicitud actualizado.', 'success');
  } catch (error) {
    console.error('Error al cambiar estado:', error);
    if (statusSelect && previousStatus) statusSelect.value = previousStatus;
    showRequestsAlert(error.message || 'No se pudo actualizar el estado de la solicitud.');
  } finally {
    if (statusSelect) statusSelect.disabled = false;
  }
};

async function loadAdminRequests() {
  try {
    const response = await fetch(ADMIN_REQUESTS_ENDPOINTS.list, {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      throw new Error(data.mensaje || 'No se pudieron cargar las solicitudes');
    }

    renderAdminHeader(data.admin);
    requestsList = Array.isArray(data.solicitudes) ? data.solicitudes : [];
    applyRequestsFilters();
    showRequestsAlert('');
  } catch (error) {
    console.error('Error al cargar las solicitudes:', error);
    showRequestsAlert(error.message || 'No se pudieron cargar las solicitudes.');
    renderRequestsTable([]);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('formFiltroSolicitudes');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      applyRequestsFilters();
    });
  }

  document.getElementById('buscarSolicitudInput')?.addEventListener('input', applyRequestsFilters);
  document.getElementById('filtroEstadoSelect')?.addEventListener('change', applyRequestsFilters);

  loadAdminRequests();
});