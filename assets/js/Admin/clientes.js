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
