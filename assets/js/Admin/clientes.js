(() => {
  const API = '../../backend/controllers/AdminClientesController.php';
  let clients = [];

  const esc = (value) => {
    const element = document.createElement('div');
    element.textContent = value ?? '';
    return element.innerHTML;
  };

  function formatDate(value) {
    if (!value) return 'Sin fecha';
    const date = new Date(String(value).replace(' ', 'T'));
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function showError(message) {
    const container = document.getElementById('clientsError');
    if (!container) return;
    container.innerHTML = message
      ? `<div class="alert alert-danger d-flex justify-content-between align-items-center">
           <span><i class="bi bi-exclamation-triangle-fill me-2"></i>${esc(message)}</span>
           <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
         </div>`
      : '';
  }

  function render(items) {
    const tbody = document.getElementById('clientsTableBody');
    const emptyState = document.getElementById('emptyState');
    const tableWrapper = document.querySelector('.table-responsive');
    const badge = document.getElementById('clientCountBadge');

    if (badge) {
      badge.textContent = `Total Clientes: ${clients.length}`;
    }

    if (!items.length) {
      if (tbody) tbody.innerHTML = '';
      tableWrapper?.classList.add('d-none');
      emptyState?.classList.remove('d-none');
      return;
    }

    tableWrapper?.classList.remove('d-none');
    emptyState?.classList.add('d-none');
    if (!tbody) return;

    tbody.innerHTML = items.map((client) => {
      const name = client.nombre || 'Cliente';
      const initial = name.trim().charAt(0).toUpperCase() || 'C';
      const active = Boolean(client.activo);
      const status = active
        ? '<span class="badge bg-success bg-opacity-25 text-success border border-success border-opacity-25 px-3 py-2 rounded-pill"><i class="bi bi-check-circle-fill me-1"></i>Activo</span>'
        : '<span class="badge bg-danger bg-opacity-25 text-danger border border-danger border-opacity-25 px-3 py-2 rounded-pill"><i class="bi bi-slash-circle me-1"></i>Inactivo</span>';
      const action = active
        ? `<button type="button" class="btn btn-outline-danger btn-sm rounded-pill" data-action="toggle" data-user="${client.usuario_id}" data-active="0"><i class="bi bi-slash-circle me-1"></i>Suspender</button>`
        : `<button type="button" class="btn btn-outline-success btn-sm rounded-pill" data-action="toggle" data-user="${client.usuario_id}" data-active="1"><i class="bi bi-check-circle me-1"></i>Habilitar</button>`;
      const requests = Number(client.solicitudes || 0);

      return `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-3">
              <div class="client-avatar rounded-circle d-flex align-items-center justify-content-center fw-bold text-white">${esc(initial)}</div>
              <div>
                <strong class="text-white d-block">${esc(name)}</strong>
                <span class="text-white-50 small">ID: #C-${client.id}</span>
              </div>
            </div>
          </td>
          <td>
            <div class="text-white small"><i class="bi bi-envelope text-info me-1"></i>${esc(client.email || 'Sin correo')}</div>
            <div class="text-white-50 small"><i class="bi bi-telephone text-success me-1"></i>${esc(client.telefono || 'Sin telefono')}</div>
          </td>
          <td>
            <div class="text-white fw-semibold">${esc(client.ciudad || 'Sin ciudad')}</div>
            <div class="text-white-50 small">${esc(client.direccion || 'Sin direccion')}</div>
          </td>
          <td><span class="text-white-50 small">${esc(formatDate(client.fecha_registro))}</span></td>
          <td><span class="badge bg-primary bg-opacity-25 text-info border border-info border-opacity-25 px-3 py-2 rounded-pill fw-bold">${requests} solicitud${requests === 1 ? '' : 'es'}</span></td>
          <td>${status}</td>
          <td><div class="d-flex flex-wrap gap-2">${action}</div></td>
        </tr>`;
    }).join('');
  }

  function applyFilter() {
    const input = document.getElementById('searchInput');
    const reset = document.getElementById('resetBtn');
    const query = (input?.value || '').trim().toLowerCase();
    reset?.classList.toggle('d-none', !query);

    const filtered = !query
      ? clients
      : clients.filter((client) => [
          client.id,
          client.nombre,
          client.email,
          client.telefono,
          client.ciudad,
          client.direccion
        ].some((value) => String(value || '').toLowerCase().includes(query)));

    render(filtered);
  }

  async function loadClients() {
    try {
      showError('');
      const response = await fetch(`${API}?action=listar`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        throw new Error(data.mensaje || 'No se pudieron cargar los clientes.');
      }

      clients = Array.isArray(data.clientes) ? data.clientes : [];
      applyFilter();
    } catch (error) {
      const tbody = document.getElementById('clientsTableBody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-5 text-danger">No fue posible cargar los clientes.</td></tr>';
      }
      showError(error.message);
    }
  }

  document.getElementById('searchForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    applyFilter();
  });
  document.getElementById('searchInput')?.addEventListener('input', applyFilter);
  document.getElementById('resetBtn')?.addEventListener('click', () => {
    const input = document.getElementById('searchInput');
    if (input) input.value = '';
    applyFilter();
  });
  document.getElementById('showAllBtn')?.addEventListener('click', () => {
    const input = document.getElementById('searchInput');
    if (input) input.value = '';
    applyFilter();
  });

  document.getElementById('clientsTableBody')?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action="toggle"]');
    if (!button) return;

    const activo = Number(button.dataset.active);
    const usuarioId = Number(button.dataset.user);
    button.disabled = true;

    try {
      const response = await fetch(`${API}?action=cambiarEstado`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ usuario_id: usuarioId, activo })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        throw new Error(data.mensaje || 'No se pudo actualizar el cliente.');
      }

      clients = clients.map((client) =>
        Number(client.usuario_id) === usuarioId
          ? { ...client, activo: activo === 1 }
          : client
      );
      applyFilter();
      showError('');
    } catch (error) {
      showError(error.message);
      button.disabled = false;
    }
  });

  document.addEventListener('DOMContentLoaded', loadClients);
})();
