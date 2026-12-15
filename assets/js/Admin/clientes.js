(() => {
  const API = '../../backend/controllers/AdminClientesController.php';
  const PAGE_SIZE = 10;
  let page = 1;
  let pages = 1;
  let totalGlobal = 0;
  let loading = false;
  let searchTimer;

  const esc = value => {
    const element = document.createElement('div');
    element.textContent = value ?? '';
    return element.innerHTML;
  };

  function formatDate(value) {
    if (!value) return 'Sin fecha';
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function showError(message, type = 'danger') {
    const container = document.getElementById('clientsError');
    if (!container) return;
    container.innerHTML = message
      ? `<div class="alert alert-${type} d-flex justify-content-between align-items-center" role="alert">
           <span>${esc(message)}</span>
           <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
         </div>`
      : '';
  }

  function getFilters() {
    return {
      q: document.getElementById('searchInput')?.value.trim() || '',
      nombre: document.getElementById('clientNameFilter')?.value.trim() || '',
      email: document.getElementById('clientEmailFilter')?.value.trim() || '',
      ciudad: document.getElementById('clientCityFilter')?.value.trim() || ''
    };
  }

  function updateExportLink() {
    const link = document.getElementById('exportClientsBtn');
    if (!link) return;
    const params = new URLSearchParams({ action: 'exportar', ...getFilters() });
    link.href = `${API}?${params.toString()}`;
  }

  function renderPagination(pagination) {
    const nav = document.getElementById('clientsPagination');
    const summary = document.getElementById('clientsPageSummary');
    if (!nav || !summary) return;

    page = Number(pagination.pagina || 1);
    pages = Number(pagination.paginas || 1);
    totalGlobal = Number(pagination.total_global || 0);
    const filtered = Number(pagination.total_filtrado || 0);
    const first = filtered ? (page - 1) * PAGE_SIZE + 1 : 0;
    const last = Math.min(page * PAGE_SIZE, filtered);
    summary.textContent = `Mostrando ${first}-${last} de ${filtered} filtrados · Total de clientes: ${totalGlobal}`;

    if (pages <= 1) {
      nav.replaceChildren();
      return;
    }

    const button = (label, target, disabled, active = false, aria = '') => `
      <li class="page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}">
        <button class="page-link" type="button" data-page="${target}" ${disabled ? 'disabled' : ''} ${aria}>
          ${label}
        </button>
      </li>`;
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    const end = Math.min(pages, start + 4);
    nav.innerHTML = button('«', page - 1, page <= 1, false, 'aria-label="Página anterior"') +
      Array.from({ length: end - start + 1 }, (_, index) => {
        const current = start + index;
        return button(current, current, false, current === page, current === page ? 'aria-current="page"' : '');
      }).join('') +
      button('»', page + 1, page >= pages, false, 'aria-label="Página siguiente"');
  }

  function renderClients(clients) {
    const tbody = document.getElementById('clientsTableBody');
    const emptyState = document.getElementById('emptyState');
    const tableWrapper = document.querySelector('.table-responsive');
    if (!tbody) return;

    if (!clients.length) {
      tbody.replaceChildren();
      tableWrapper?.classList.add('d-none');
      emptyState?.classList.remove('d-none');
      return;
    }

    tableWrapper?.classList.remove('d-none');
    emptyState?.classList.add('d-none');
    tbody.innerHTML = clients.map(client => {
      const name = client.nombre || 'Cliente';
      const initials = name.trim().charAt(0).toUpperCase() || 'C';
      const active = Boolean(client.activo);
      const problems = Array.isArray(client.problemas_contacto) ? client.problemas_contacto : [];
      const contactStatus = problems.length
        ? `<span class="badge bg-warning text-dark" title="${esc(problems.join(', '))}"><i class="bi bi-exclamation-triangle me-1"></i>${problems.length} alerta${problems.length === 1 ? '' : 's'}</span>`
        : '<span class="badge bg-success bg-opacity-25 text-success">Contacto válido</span>';
      const status = active
        ? '<span class="badge bg-success bg-opacity-25 text-success">Activo</span>'
        : '<span class="badge bg-danger bg-opacity-25 text-danger">Inactivo</span>';
      const action = active
        ? `<button type="button" class="btn btn-outline-danger btn-sm rounded-pill" data-action="toggle" data-user="${Number(client.usuario_id)}" data-active="0"><i class="bi bi-slash-circle me-1"></i>Suspender</button>`
        : `<button type="button" class="btn btn-outline-success btn-sm rounded-pill" data-action="toggle" data-user="${Number(client.usuario_id)}" data-active="1"><i class="bi bi-check-circle me-1"></i>Habilitar</button>`;

      return `<tr>
        <td><div class="d-flex align-items-center gap-3">
          <div class="client-avatar rounded-circle d-flex align-items-center justify-content-center fw-bold text-white">${esc(initials)}</div>
          <div><strong class="text-white d-block">${esc(name)}</strong><span class="text-white-50 small">ID: #C-${Number(client.id)}</span></div>
        </div></td>
        <td><div class="text-white small"><i class="bi bi-envelope text-info me-1"></i>${esc(client.email || 'Sin correo')}</div>
          <div class="text-white-50 small"><i class="bi bi-telephone text-success me-1"></i>${esc(client.telefono || 'Sin teléfono')}</div></td>
        <td><div class="text-white fw-semibold">${esc(client.ciudad || 'Sin ciudad')}</div><div class="text-white-50 small">${esc(client.direccion || 'Sin dirección')}</div></td>
        <td><span class="text-white-50 small">${esc(formatDate(client.fecha_registro))}</span></td>
        <td><span class="badge bg-primary bg-opacity-25 text-info">${Number(client.solicitudes || 0)}</span></td>
        <td>${contactStatus}</td>
        <td>${status}</td>
        <td><div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-outline-info btn-sm rounded-pill" data-action="detail" data-client="${Number(client.id)}"><i class="bi bi-eye me-1"></i>Detalle</button>
          ${action}
        </div></td>
      </tr>`;
    }).join('');
  }

  async function loadClients(targetPage = page) {
    if (loading) return;
    loading = true;
    page = targetPage;
    showError('');
    updateExportLink();

    const params = new URLSearchParams({ action: 'listar', page: String(page), per_page: String(PAGE_SIZE), ...getFilters() });
    try {
      const response = await fetch(`${API}?${params}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudieron cargar los clientes.');
      renderClients(Array.isArray(data.clientes) ? data.clientes : []);
      renderPagination(data.paginacion || {});
    } catch (error) {
      showError(error.message);
    } finally {
      loading = false;
    }
  }

  function scheduleSearch() {
    clearTimeout(searchTimer);
    page = 1;
    searchTimer = setTimeout(() => loadClients(1), 250);
  }

  async function showClientDetail(clientId) {
    const modalEl = document.getElementById('clientDetailModal');
    const body = document.getElementById('clientDetailBody');
    const title = document.getElementById('clientDetailTitle');
    const subtitle = document.getElementById('clientDetailSubtitle');
    if (!modalEl || !body) return;

    title.textContent = 'Detalle del cliente';
    subtitle.textContent = '';
    body.innerHTML = '<div class="text-center py-4"><span class="spinner-border text-info" role="status"></span></div>';
    bootstrap.Modal.getOrCreateInstance(modalEl).show();

    try {
      const response = await fetch(`${API}?action=detalle&id=${encodeURIComponent(clientId)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudo consultar el detalle.');

      const client = data.cliente;
      const requests = Array.isArray(data.solicitudes) ? data.solicitudes : [];
      const issues = client.problemas_contacto || [];
      title.textContent = client.nombre || 'Detalle del cliente';
      subtitle.textContent = `Cliente #C-${Number(client.id)} · Registrado ${formatDate(client.fecha_registro)}`;
      body.innerHTML = `
        <div class="row g-3 mb-4">
          ${[
            ['Correo', client.email], ['Teléfono', client.telefono], ['Ciudad', client.ciudad],
            ['Dirección', client.direccion], ['Cuenta', client.activo ? 'Activa' : 'Inactiva'],
            ['Solicitudes', Number(client.solicitudes || 0)]
          ].map(([label, value]) => `<div class="col-md-4"><div class="p-3 rounded border border-secondary h-100"><small class="text-white-50 d-block">${label}</small><strong>${esc(value || 'No informado')}</strong></div></div>`).join('')}
        </div>
        ${issues.length ? `<div class="alert alert-warning"><strong>Revisar datos de contacto:</strong><ul class="mb-0 mt-1">${issues.map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>` : '<div class="alert alert-success py-2">Los datos de contacto pasaron las validaciones disponibles.</div>'}
        <h3 class="h6 fw-bold mt-4 mb-3">Historial de solicitudes (${requests.length})</h3>
        <div class="table-responsive"><table class="table table-dark table-sm align-middle">
          <thead><tr><th>#</th><th>Fecha</th><th>Servicio</th><th>Problema</th><th>Estado</th><th>Técnico</th><th>Costo</th></tr></thead>
          <tbody>${requests.length ? requests.map(request => `<tr>
            <td>#${Number(request.id)}</td><td>${esc(formatDate(request.fecha))}</td>
            <td>${esc(request.categoria)}</td><td>${esc(request.problema)}</td>
            <td>${esc(request.estado)}</td><td>${esc(request.tecnico || 'Por asignar')}</td>
            <td>${request.costo === null ? '—' : `$${Number(request.costo).toLocaleString('es-CO')} COP`}</td>
          </tr>`).join('') : '<tr><td colspan="7" class="text-center text-white-50 py-3">Este cliente todavía no tiene solicitudes.</td></tr>'}</tbody>
        </table></div>`;
    } catch (error) {
      body.innerHTML = `<div class="alert alert-danger">${esc(error.message)}</div>`;
    }
  }

  document.getElementById('searchForm')?.addEventListener('submit', event => {
    event.preventDefault();
    loadClients(1);
  });
  ['searchInput', 'clientNameFilter', 'clientEmailFilter', 'clientCityFilter'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', scheduleSearch);
  });
  document.getElementById('resetBtn')?.addEventListener('click', () => {
    ['searchInput', 'clientNameFilter', 'clientEmailFilter', 'clientCityFilter'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.value = '';
    });
    loadClients(1);
  });
  document.getElementById('showAllBtn')?.addEventListener('click', () => {
    ['searchInput', 'clientNameFilter', 'clientEmailFilter', 'clientCityFilter'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.value = '';
    });
    loadClients(1);
  });
  document.getElementById('clientsPagination')?.addEventListener('click', event => {
    const button = event.target.closest('button[data-page]');
    if (!button || button.disabled) return;
    loadClients(Number(button.dataset.page));
  });
  document.getElementById('clientsTableBody')?.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button.dataset.action === 'detail') {
      showClientDetail(Number(button.dataset.client));
      return;
    }
    if (button.dataset.action !== 'toggle') return;

    const userId = Number(button.dataset.user);
    const active = Number(button.dataset.active);
    button.disabled = true;
    try {
      const response = await fetch(`${API}?action=cambiarEstado`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ usuario_id: userId, activo: active })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudo actualizar el cliente.');
      showError(data.mensaje, 'success');
      await loadClients(page);
    } catch (error) {
      showError(error.message);
      button.disabled = false;
    }
  });

  document.addEventListener('DOMContentLoaded', () => loadClients(1));
})();
