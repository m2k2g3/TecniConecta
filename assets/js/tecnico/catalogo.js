// assets/js/tecnico/catalogo.js
const API_CATALOGO = '../../backend/controllers/CatalogoTecnicoController.php';
let tecnicoActualId = null;

function formatearCOP(valor) {
    const num = Number(valor);
    if (!Number.isFinite(num) || num <= 0) return '$0 COP';
    return `$${num.toLocaleString('es-CO')} COP`;
}

function escaparHTML(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}

async function cargarBarraNavegacionCatalogo() {
    const navContainer = document.getElementById('technicianNavContainer');
    if (!navContainer) return;

    try {
        const res = await fetch('_TechnicianNav.html', { credentials: 'same-origin' });
        if (res.ok) {
            navContainer.innerHTML = await res.text();
            const linkActivo = navContainer.querySelector('[data-nav="catalogo"]');
            if (linkActivo) {
                linkActivo.classList.add('active');
            }
        }
    } catch (err) {
        console.error('Error cargando _TechnicianNav.html:', err);
    }
}

async function cargarGaleriaCatalogo() {
    const grid = document.getElementById('gridCatalogo');
    if (!grid) return;

    try {
        const res = await fetch(API_CATALOGO, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || 'No se pudo cargar el catálogo.');
        }

        tecnicoActualId = data.tecnicoId;

        const navUsuarioEl = document.getElementById('navUsuarioNombre');
        if (navUsuarioEl && data.nombreUsuario) {
            navUsuarioEl.textContent = data.nombreUsuario;
        }

        renderizarGaleria(data.items || []);
    } catch (err) {
        console.error('Error cargando catálogo:', err);
        grid.innerHTML = `
            <div class="col-12">
                <div class="alert alert-danger mb-0">${escaparHTML(err.message)}</div>
            </div>
        `;
    }
}

function renderizarGaleria(items) {
    const grid = document.getElementById('gridCatalogo');
    if (!grid) return;

    if (!items.length) {
        grid.innerHTML = `
            <div class="col-12">
                <div class="box-interno p-5 text-center text-secondary">
                    <i class="bi bi-images fs-1 d-block mb-2 text-info"></i>
                    <p class="mb-0">Aún no tienes trabajos publicados en tu catálogo. Usa el botón <strong>Publicar Nuevo Trabajo</strong> para agregar el primero.</p>
                </div>
            </div>
        `;
        return;
    }

    grid.innerHTML = items.map(item => {
        const imgSrc = item.UrlImagen
            ? `../../${String(item.UrlImagen).replace(/^\/+/, '')}`
            : 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=600&q=80';
        const fecha = item.FechaCreacion ? String(item.FechaCreacion).split(' ')[0] : '';

        return `
            <div class="col-md-4">
                <div class="box-interno overflow-hidden h-100 d-flex flex-column justify-content-between">
                    <div>
                        <div class="position-relative">
                            <img src="${escaparHTML(imgSrc)}" class="w-100" style="height: 185px; object-fit: cover;" alt="${escaparHTML(item.Titulo)}">
                            <span class="badge bg-dark bg-opacity-75 position-absolute top-0 end-0 m-2">${escaparHTML(fecha)}</span>
                        </div>
                        <div class="p-3">
                            <h6 class="fw-bold text-white mb-2">${escaparHTML(item.Titulo)}</h6>
                            <p class="text-secondary small mb-0">${escaparHTML(item.Descripcion ?? 'Trabajo técnico realizado en Duitama.')}</p>
                        </div>
                    </div>
                    <div class="p-3 pt-0 d-flex justify-content-between align-items-center">
                        <div>
                            <span class="text-secondary d-block" style="font-size: 10px;">Precio Referencial:</span>
                            <strong class="text-success fs-5">${formatearCOP(item.Precio)}</strong>
                        </div>
                        <button type="button"
                                class="btn btn-outline-danger btn-sm rounded-circle btn-eliminar-trabajo"
                                data-id="${Number(item.Id)}"
                                title="Eliminar trabajo">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    grid.querySelectorAll('.btn-eliminar-trabajo').forEach(btn => {
        btn.addEventListener('click', async () => {
            const itemId = Number(btn.dataset.id);
            if (!itemId) return;

            const confirmar = confirm('¿Deseas eliminar este trabajo de tu catálogo?');
            if (!confirmar) return;

            try {
                btn.disabled = true;
                const res = await fetch(API_CATALOGO, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        accion: 'eliminar',
                        id: itemId
                    })
                });
                const data = await res.json();
                if (!data.success) throw new Error(data.message);

                await cargarGaleriaCatalogo();
            } catch (err) {
                alert('No se pudo eliminar el trabajo: ' + err.message);
                btn.disabled = false;
            }
        });
    });
}

function configurarFormularioCatalogo() {
    const form = document.getElementById('formNuevoTrabajo');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btnSubmit = form.querySelector('button[type="submit"]');
        const formData = new FormData(form);
        formData.append('accion', 'crear');

        try {
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Publicando...';
            }

            const res = await fetch(API_CATALOGO, {
                method: 'POST',
                credentials: 'same-origin',
                body: formData
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.message || 'No se pudo publicar el trabajo.');
            }

            form.reset();

            const modalEl = document.getElementById('modalNuevoTrabajo');
            if (modalEl && window.bootstrap) {
                const modalInstance = bootstrap.Modal.getInstance(modalEl);
                if (modalInstance) modalInstance.hide();
            }

            await cargarGaleriaCatalogo();
        } catch (err) {
            alert('Error al publicar: ' + err.message);
        } finally {
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'Publicar';
            }
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacionCatalogo();
    configurarFormularioCatalogo();
    await cargarGaleriaCatalogo();
});