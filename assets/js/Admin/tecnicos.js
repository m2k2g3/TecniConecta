// assets/js/admin/tecnicos.js

const ADMIN_TECH_ENDPOINTS = {
  list: '../../backend/controllers/AdminTecnicosController.php?action=listar',
  toggleStatus: '../../backend/controllers/AdminTecnicosController.php?action=cambiarEstado'
};

let techniciansList = [];

function showTechnicianError(message = '') {
  const alert = document.getElementById('techniciansError');
  if (!alert) return;
  alert.textContent = message;
  alert.classList.toggle('d-none', !message);
}

function formatCOP(value) {
  const num = Number(value || 0);
  return '$' + num.toLocaleString('es-CO') + ' COP';
}

function getStatusBadge(status = '') {
  const normalized = status.toLowerCase().trim();
  if (normalized === 'suspendido') {
    return `<span class="status-suspended"><i class="bi bi-slash-circle me-1"></i>Suspendido</span>`;
  }
  if (normalized === 'pendiente') {
    return `<span class="status-pending"><i class="bi bi-clock me-1"></i>Pendiente</span>`;
  }
  return `<span class="status-approved"><i class="bi bi-check-circle me-1"></i>Aprobado</span>`;
}

function renderAdminHeader(admin) {
  if (!admin || !admin.nombre) return;
  const navName = document.getElementById('adminNavName');
  if (navName) navName.textContent = admin.nombre;
}

function renderTechniciansTable(items) {
  const tbody = document.getElementById('techniciansTableBody');
  const totalBadge = document.getElementById('totalProfessionalsBadge');

  if (totalBadge) {
    totalBadge.textContent = `Total: ${items.length} ${items.length === 1 ? 'profesional' : 'profesionales'}`;
  }

  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-muted-custom">
          No se encontraron técnicos con los filtros seleccionados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map(tech => {
    const isSuspended = (tech.estado || '').toLowerCase().trim() === 'suspendido';
    const pdfHtml = tech.documento_pdf
      ? `<div><a href="${tech.documento_pdf}" target="_blank" class="pdf-link"><i class="bi bi-file-earmark-pdf-fill"></i> Ver PDF</a></div>`
      : '';

    const actionBtn = isSuspended
      ? `<button type="button" class="btn btn-activate" onclick="toggleTechnicianStatus(${tech.id}, 'Aprobado')">
           <i class="bi bi-check-circle me-1"></i>Habilitar
         </button>`
      : `<button type="button" class="btn btn-suspend" onclick="toggleTechnicianStatus(${tech.id}, 'Suspendido')">
           <i class="bi bi-slash-circle me-1"></i>Suspender
         </button>`;

    return `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-3">
            <img src="${tech.avatar || ''}" alt="${tech.nombre || 'Técnico'}" class="tech-avatar">
            <div>
              <div class="fw-bold text-white">${tech.nombre || ''}</div>
              <div class="small text-muted-custom">
                ID: #${tech.id} | ${tech.experiencia || '0 años exp.'} · <span class="text-info">${tech.trabajos_realizados ?? 0} trabajos</span>
              </div>
              ${pdfHtml}
            </div>
          </div>
        </td>

        <td>
          <span class="badge-specialty">${tech.especialidad || ''}</span>
          <div class="small text-muted-custom">${tech.descripcion_servicio || ''}</div>
        </td>

        <td>
          <span class="fw-bold text-warning">★ ${tech.calificacion ?? '0.0'}</span>
        </td>

        <td>
          <div class="fw-bold text-white">${formatCOP(tech.tarifa_base)}</div>
          <div class="small text-muted-custom">Máx: ${formatCOP(tech.tarifa_max)}</div>
        </td>

        <td>
          ${getStatusBadge(tech.estado)}
        </td>

        <td class="text-end">
          ${actionBtn}
        </td>
      </tr>
    `;
  }).join('');
}

function applyClientFilters() {
  const query = (document.getElementById('searchTechInput')?.value || '').trim().toLowerCase();
  const statusFilter = (document.getElementById('statusFilterSelect')?.value || '').trim().toLowerCase();
  const categoryFilter = (document.getElementById('categoryFilterSelect')?.value || '').trim().toLowerCase();

  const filtered = techniciansList.filter(tech => {
    const matchesQuery = !query ||
      String(tech.id || '').toLowerCase().includes(query) ||
      (tech.nombre || '').toLowerCase().includes(query) ||
      (tech.email || '').toLowerCase().includes(query) ||
      (tech.especialidad || '').toLowerCase().includes(query) ||
      (tech.descripcion_servicio || '').toLowerCase().includes(query);

    const matchesStatus = !statusFilter || (tech.estado || '').toLowerCase().trim() === statusFilter;
    const matchesCategory = !categoryFilter || (tech.especialidad || '').toLowerCase().trim() === categoryFilter;

    return matchesQuery && matchesStatus && matchesCategory;
  });

  renderTechniciansTable(filtered);
}

window.toggleTechnicianStatus = async function (techId, newStatus) {
  try {
    const response = await fetch(ADMIN_TECH_ENDPOINTS.toggleStatus, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id_tecnico: techId,
        estado: newStatus
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) {
      throw new Error(result.mensaje || 'No se pudo actualizar el estado del técnico');
    }

    techniciansList = techniciansList.map(t =>
      Number(t.id) === Number(techId)
        ? { ...t, estado: newStatus, activo: newStatus !== 'Suspendido' ? 1 : 0 }
        : t
    );
    applyClientFilters();
    showTechnicianError('');
  } catch (error) {
    console.error('Error al cambiar estado del técnico:', error);
    showTechnicianError(error.message || 'No se pudo actualizar el estado del técnico.');
  }
};

async function loadTechniciansDirectory() {
  try {
    const response = await fetch(ADMIN_TECH_ENDPOINTS.list, {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`El servidor respondió con contenido no válido (${response.status}).`);
    }

    const data = await response.json();
    if (!response.ok || data.ok === false) {
      throw new Error(data.mensaje || 'No se pudo cargar el directorio de técnicos.');
    }

    renderAdminHeader(data.admin);
    techniciansList = Array.isArray(data.tecnicos) ? data.tecnicos : [];
    applyClientFilters();
    showTechnicianError('');
  } catch (error) {
    console.error('Error al cargar el directorio de técnicos:', error);
    showTechnicianError(error.message || 'No se pudo cargar el directorio de técnicos.');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('filterTechniciansForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      applyClientFilters();
    });
  }

  document.getElementById('searchTechInput')?.addEventListener('input', applyClientFilters);
  document.getElementById('statusFilterSelect')?.addEventListener('change', applyClientFilters);
  document.getElementById('categoryFilterSelect')?.addEventListener('change', applyClientFilters);

  loadTechniciansDirectory();
});