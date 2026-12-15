<<<<<<< HEAD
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
    return date.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function showError(message) {
    const container = document.getElementById('clientsError');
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

    document.getElementById('clientCountBadge').textContent =
      `Total Clientes: ${clients.length}`;

    if (!items.length) {
      tbody.innerHTML = '';
      tableWrapper.classList.add('d-none');
      emptyState.classList.remove('d-none');
      return;
    }

    tableWrapper.classList.remove('d-none');
    emptyState.classList.add('d-none');
    tbody.innerHTML = items.map((client) => {
      const name = client.nombre || 'Cliente';
      const initial = name.trim().charAt(0).toUpperCase() || 'C';
      const active = Boolean(client.activo);
      const status = active
        ? '<span class="badge bg-success bg-opacity-25 text-success border border-success border-opacity-25 px-3 py-2 rounded-pill"><i class="bi bi-check-circle-fill me-1"></i>Activo</span>'
        : '<span class="badge bg-danger bg-opacity-25 text-danger border border-danger border-opacity-25 px-3 py-2 rounded-pill"><i class="bi bi-slash-circle me-1"></i>Suspendido</span>';
      const action = active
        ? `<button type="button" class="btn btn-outline-danger btn-sm rounded-pill" data-action="toggle" data-user="${client.usuario_id}" data-active="0"><i class="bi bi-slash-circle me-1"></i>Suspender</button>`
        : `<button type="button" class="btn btn-outline-success btn-sm rounded-pill" data-action="toggle" data-user="${client.usuario_id}" data-active="1"><i class="bi bi-check-circle me-1"></i>Habilitar</button>`;

      return `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-3">
              <div class="client-avatar rounded-circle d-flex align-items-center justify-content-center fw-bold text-white">${esc(initial)}</div>
              <div><strong class="text-white d-block">${esc(name)}</strong><span class="text-white-50 small">ID: #C-${client.id}</span></div>
            </div>
          </td>
          <td>
            <div class="text-white small"><i class="bi bi-envelope text-info me-1"></i>${esc(client.email || 'Sin correo')}</div>
            <div class="text-white-50 small"><i class="bi bi-telephone text-success me-1"></i>${esc(client.telefono || 'Sin teléfono')}</div>
          </td>
          <td>
            <div class="text-white fw-semibold">${esc(client.ciudad || 'Sin ciudad')}</div>
            <div class="text-white-50 small">${esc(client.direccion || 'Sin dirección')}</div>
          </td>
          <td><span class="text-white-50 small">${esc(formatDate(client.fecha_registro))}</span></td>
          <td><span class="badge bg-primary bg-opacity-25 text-info border border-info border-opacity-25 px-3 py-2 rounded-pill fw-bold">${client.solicitudes} solicitud${client.solicitudes === 1 ? '' : 'es'}</span></td>
          <td>${status}</td>
          <td>
            <div class="d-flex flex-wrap gap-2">
              ${action}
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  function applyFilter() {
    const query = (document.getElementById('searchInput').value || '').trim().toLowerCase();
    document.getElementById('resetBtn').classList.toggle('d-none', !query);
    const filtered = !query ? clients : clients.filter((client) => [
      client.id, client.nombre, client.email, client.telefono,
      client.ciudad, client.direccion
    ].some((value) => String(value || '').toLowerCase().includes(query)));
    render(filtered);
  }

  async function loadClients() {
    try {
      showError('');
      const response = await fetch(`${API}?action=listar`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        throw new Error(data.mensaje || 'No se pudieron cargar los clientes.');
      }
      clients = Array.isArray(data.clientes) ? data.clientes : [];
      applyFilter();
    } catch (error) {
      document.getElementById('clientsTableBody').innerHTML =
        '<tr><td colspan="7" class="text-center py-5 text-danger">No fue posible cargar los clientes.</td></tr>';
      showError(error.message);
    }
  }

  document.getElementById('searchForm').addEventListener('submit', (event) => {
    event.preventDefault();
    applyFilter();
  });
  document.getElementById('searchInput').addEventListener('input', applyFilter);
  document.getElementById('resetBtn').addEventListener('click', () => {
    document.getElementById('searchInput').value = '';
    applyFilter();
  });
  document.getElementById('showAllBtn').addEventListener('click', () => {
    document.getElementById('searchInput').value = '';
    applyFilter();
  });

  document.getElementById('clientsTableBody').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action="toggle"]');
    if (!button) return;
    const activo = Number(button.dataset.active);
    const usuarioId = Number(button.dataset.user);
    button.disabled = true;
    try {
      const response = await fetch(`${API}?action=cambiarEstado`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ usuario_id: usuarioId, activo })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.mensaje || 'No se pudo actualizar el cliente.');
      clients = clients.map((client) =>
        Number(client.usuario_id) === usuarioId ? { ...client, activo: activo === 1 } : client
      );
      applyFilter();
      showError('');
    } catch (error) {
      showError(error.message);
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    loadClients();
  });
})();
=======
document.addEventListener('DOMContentLoaded', () => {
    const API = '../../backend/controllers/AdminClientesController.php';

    const tbody = document.querySelector('#clientsTable tbody');
    const searchInput = document.getElementById('searchInput');
    const searchForm = document.getElementById('searchForm');
    const resetBtn = document.getElementById('resetBtn');
    const showAllBtn = document.getElementById('showAllBtn');
    const emptyState = document.getElementById('emptyState');
    const tableWrapper = document.getElementById('tableWrapper');
    const clientCountBadge = document.getElementById('clientCountBadge');
    const alertContainer = document.getElementById('alertClientesAdmin');

    let todosLosClientes = [];

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatearFecha(fechaIso) {
        if (!fechaIso) return 'Sin fecha';
        const fecha = new Date(String(fechaIso).replace(' ', 'T'));
        if (Number.isNaN(fecha.getTime())) return String(fechaIso);
        return fecha.toLocaleDateString('es-CO', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    }

    function mostrarError(mensaje) {
        if (!alertContainer) return;
        alertContainer.innerHTML = `
            <div class="alert alert-danger py-2 small mb-3" role="alert">
                <i class="bi bi-exclamation-triangle-fill me-1"></i> ${escaparHtml(mensaje)}
            </div>
        `;
    }

    function actualizarContador(cantidad) {
        if (!clientCountBadge) return;
        clientCountBadge.textContent = `Total Clientes: ${cantidad}`;
    }

    function renderizarTabla(lista) {
        if (!tbody) return;
        actualizarContador(lista.length);

        if (lista.length === 0) {
            tbody.innerHTML = '';
            tableWrapper?.classList.add('d-none');
            emptyState?.classList.remove('d-none');
            return;
        }

        emptyState?.classList.add('d-none');
        tableWrapper?.classList.remove('d-none');

        tbody.innerHTML = lista.map((c) => {
            const inicial = (c.nombre || 'C').trim().charAt(0).toUpperCase();
            const telefono = c.telefono ? escaparHtml(c.telefono) : 'Sin teléfono';
            const ciudad = c.ciudad ? escaparHtml(c.ciudad) : 'Sin ciudad';
            const direccion = c.direccion ? escaparHtml(c.direccion) : 'Sin dirección';
            const total = Number(c.total_solicitudes || 0);
            const etiquetaSolicitudes = total === 1 ? '1 servicio' : `${total} servicios`;
            const badgeEstado = c.activo
                ? `<span class="badge bg-success bg-opacity-25 text-success border border-success border-opacity-25 px-3 py-2 rounded-pill">
                       <i class="bi bi-check-circle-fill me-1"></i> Activo
                   </span>`
                : `<span class="badge bg-secondary bg-opacity-25 text-light border border-secondary border-opacity-25 px-3 py-2 rounded-pill">
                       <i class="bi bi-slash-circle me-1"></i> Inactivo
                   </span>`;

            return `
                <tr class="client-row">
                    <td>
                        <div class="d-flex align-items-center gap-3">
                            <div class="rounded-circle d-flex align-items-center justify-content-center fw-bold text-white"
                                 style="width: 42px; height: 42px; background: linear-gradient(135deg, #A855F7, #6366F1);">
                                ${escaparHtml(inicial)}
                            </div>
                            <div>
                                <strong class="text-white d-block">${escaparHtml(c.nombre)}</strong>
                                <span class="text-white-50 small">ID: #C-${c.id}</span>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div class="text-white small"><i class="bi bi-envelope text-cyan me-1"></i>${escaparHtml(c.email)}</div>
                        <div class="text-white-50 small"><i class="bi bi-telephone text-success me-1"></i>${telefono}</div>
                    </td>
                    <td>
                        <div class="text-white fw-semibold">${ciudad}</div>
                        <div class="text-white-50 small">${direccion}</div>
                    </td>
                    <td>
                        <span class="text-white-50 small">${escaparHtml(formatearFecha(c.fecha_registro))}</span>
                    </td>
                    <td>
                        <span class="badge bg-primary bg-opacity-25 text-info border border-info border-opacity-25 px-3 py-2 rounded-pill fw-bold">
                            <i class="bi bi-receipt me-1"></i> ${etiquetaSolicitudes}
                        </span>
                    </td>
                    <td>${badgeEstado}</td>
                    <td>
                        <a href="solicitudes.html?search=${encodeURIComponent(c.nombre || '')}"
                           class="btn btn-outline-info btn-sm rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1">
                            <i class="bi bi-search"></i> Historial
                        </a>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function aplicarFiltro() {
        const termino = (searchInput?.value || '').trim().toLowerCase();
        resetBtn?.classList.toggle('d-none', termino === '');

        if (!termino) {
            renderizarTabla(todosLosClientes);
            return;
        }

        const filtrados = todosLosClientes.filter((c) => {
            const texto = [c.nombre, c.email, c.telefono, c.ciudad, c.direccion]
                .join(' ')
                .toLowerCase();
            return texto.includes(termino);
        });

        renderizarTabla(filtrados);
    }

    function limpiarFiltro() {
        if (searchInput) searchInput.value = '';
        aplicarFiltro();
    }

    searchInput?.addEventListener('input', aplicarFiltro);
    searchForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        aplicarFiltro();
    });
    resetBtn?.addEventListener('click', limpiarFiltro);
    showAllBtn?.addEventListener('click', limpiarFiltro);

    async function cargarClientes() {
        try {
            const res = await fetch(`${API}?action=listar`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json();

            if (!res.ok || !data.ok) {
                mostrarError(data.mensaje || 'No se pudo cargar el listado de clientes.');
                renderizarTabla([]);
                return;
            }

            todosLosClientes = Array.isArray(data.clientes) ? data.clientes : [];
            aplicarFiltro();
        } catch {
            mostrarError('Error de conexión con el servidor al cargar los clientes.');
            renderizarTabla([]);
        }
    }

    cargarClientes();
});
>>>>>>> 98fd555aac3c927118dab4880fdeddb80614238a
