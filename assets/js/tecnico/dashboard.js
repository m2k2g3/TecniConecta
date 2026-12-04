// assets/js/tecnico/dashboard.js
const API_DASHBOARD = '../../backend/controllers/TecnicoDashboardController.php';
const API_COTIZACION = '../../backend/controllers/CotizacionTecnicoController.php';

let tecnicoActualId = null;
let solicitudesCache = [];

function formatearCOP(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero) || numero <= 0) return null;
    return `$${numero.toLocaleString('es-CO')} COP`;
}

function mostrarFeedbackPantalla(mensaje, tipo = 'success') {
    const contenedor = document.getElementById('feedbackPanelContainer');
    if (!contenedor) {
        alert(mensaje);
        return;
    }

    const claseAlerta = tipo === 'success'
        ? 'alert-success border-success text-success bg-success bg-opacity-10'
        : 'alert-danger border-danger text-danger bg-danger bg-opacity-10';

    const icono = tipo === 'success'
        ? '<i class="bi bi-check-circle-fill me-2 fs-5"></i>'
        : '<i class="bi bi-exclamation-triangle-fill me-2 fs-5"></i>';

    contenedor.innerHTML = `
        <div class="alert ${claseAlerta} d-flex align-items-center justify-content-between p-3 rounded-3 mb-4" role="alert">
            <div class="d-flex align-items-center">
                ${icono}
                <span class="small fw-semibold">${mensaje}</span>
            </div>
            <button type="button" class="btn-close btn-close-white" onclick="this.parentElement.remove()" aria-label="Cerrar"></button>
        </div>
    `;
}

function obtenerBadgeEstado(estado) {
    switch (estado) {
        case 'Pendiente':
            return '<span class="badge bg-warning bg-opacity-25 text-warning border border-warning rounded-pill">Cotización Pendiente</span>';
        case 'Cotizado':
            return '<span class="badge bg-info bg-opacity-25 text-info border border-info rounded-pill">Cotizado</span>';
        case 'Aceptado':
            return '<span class="badge bg-info bg-opacity-25 text-info border border-info rounded-pill">Aceptado / En Ruta</span>';
        case 'EnProceso':
            return '<span class="badge bg-primary bg-opacity-25 text-info border border-primary rounded-pill">En Ejecución</span>';
        case 'Completado':
            return '<span class="badge bg-success bg-opacity-25 text-success border border-success rounded-pill">Completado</span>';
        case 'Cancelado':
            return '<span class="badge bg-danger bg-opacity-25 text-danger border border-danger rounded-pill">Cancelado</span>';
        default:
            return `<span class="badge bg-secondary rounded-pill">${estado}</span>`;
    }
}

async function cargarBarraNavegacion(navActiva = 'panel') {
    const contenedorNav = document.getElementById('technicianNavContainer');
    if (!contenedorNav) return;

    try {
        const res = await fetch('_TechnicianNav.html');
        if (res.ok) {
            contenedorNav.innerHTML = await res.text();
            const linkActivo = contenedorNav.querySelector(`[data-nav="${navActiva}"]`);
            if (linkActivo) {
                linkActivo.classList.add('active');
            }
        }
    } catch (err) {
        console.error('Error cargando _TechnicianNav.html:', err);
    }
}

async function cargarDashboard(tecnicoId = null) {
    try {
        const url = tecnicoId
            ? `${API_DASHBOARD}?id=${encodeURIComponent(tecnicoId)}`
            : API_DASHBOARD;

        const respuesta = await fetch(url);
        const resultado = await respuesta.json();

        if (!resultado.success) {
            throw new Error(resultado.message || 'No se pudieron cargar los datos del panel.');
        }

        tecnicoActualId = resultado.tecnicoId;
        solicitudesCache = resultado.solicitudes || [];

        const { tecnico, catalogo, solicitudes, estadisticas } = resultado;

        // 1. Perfil del técnico
        const nombreEl = document.getElementById('tecnicoNombre');
        const especialidadEl = document.getElementById('tecnicoEspecialidad');
        const califEl = document.getElementById('tecnicoCalificacion');
        const expEl = document.getElementById('tecnicoExperiencia');
        const telEl = document.getElementById('tecnicoTelefono');
        const navUsuarioEl = document.getElementById('navUsuarioNombre');

        if (nombreEl) nombreEl.textContent = tecnico.NombreCompleto;
        if (navUsuarioEl) navUsuarioEl.textContent = tecnico.NombreCompleto;
        if (especialidadEl) {
            especialidadEl.textContent = `${tecnico.CategoriaNombre}${tecnico.ServiciosOfrecidos ? ' - ' + tecnico.ServiciosOfrecidos : ''}`;
        }
        if (califEl) califEl.textContent = `${Number(tecnico.CalificacionPromedio).toFixed(1)} / 5.0`;
        if (expEl) expEl.textContent = `${tecnico.AnosExperiencia} Años`;
        if (telEl) telEl.textContent = tecnico.Telefono || 'No registrado';

        // 2. Ubicación y tarifas
        const dirEl = document.getElementById('direccionTaller');
        const tarifaBaseEl = document.getElementById('tarifaBaseVisita');
        const tarifaHoraEl = document.getElementById('tarifaHoraMax');
        const notasPagoEl = document.getElementById('notasExpectativaPago');

        if (dirEl) {
            dirEl.textContent = tecnico.TieneUbicacionFisica == 1
                ? (tecnico.DireccionFisica || 'Punto físico activo en Duitama')
                : 'Atención a domicilio en Duitama';
        }
        if (tarifaBaseEl) tarifaBaseEl.textContent = formatearCOP(tecnico.PrecioBaseVisita) || '$0 COP';
        if (tarifaHoraEl) tarifaHoraEl.textContent = formatearCOP(tecnico.TarifaPorHoraMax) || 'No definida';
        if (notasPagoEl && tecnico.NotasExpectativaPago) {
            notasPagoEl.textContent = tecnico.NotasExpectativaPago;
        }

        // 3. Contadores: Cotizaciones Pendientes y Trabajos en Ejecución
        const statTotalEl = document.getElementById('statTotalSolicitudes');
        const statCotPendientesEl = document.getElementById('statCotizacionesPendientes');
        const statEnEjecucionEl = document.getElementById('statTrabajosEnEjecucion');
        const statIngresosEl = document.getElementById('statIngresosMes');

        if (statTotalEl) statTotalEl.textContent = estadisticas.totales;
        if (statCotPendientesEl) statCotPendientesEl.textContent = estadisticas.cotizacionesPendientes;
        if (statEnEjecucionEl) statEnEjecucionEl.textContent = estadisticas.trabajosEnEjecucion;
        if (statIngresosEl) statIngresosEl.textContent = `$${Number(estadisticas.ingresosMes).toLocaleString('es-CO')}`;

        // 4. Renderizar catálogo
        renderizarCatalogo(catalogo);

        // 5. Renderizar solicitudes con formulario de cotización COP y avance de estado
        renderizarSolicitudes(solicitudes, tecnicoActualId);

    } catch (error) {
        console.error('Error al cargar el panel:', error);
        mostrarFeedbackPantalla(error.message, 'error');
        const tbody = document.getElementById('tbodySolicitudes');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-3">${error.message}</td></tr>`;
        }
    }
}

function renderizarCatalogo(catalogo) {
    const contenedor = document.getElementById('gridCatalogoPanel');
    if (!contenedor) return;

    if (!Array.isArray(catalogo) || catalogo.length === 0) {
        contenedor.innerHTML = `<div class="col-12"><p class="text-secondary text-center py-3 mb-0">No tienes trabajos publicados en tu catálogo.</p></div>`;
        return;
    }

    contenedor.innerHTML = catalogo.map(item => {
        const imgSrc = item.UrlImagen
            ? `../../${item.UrlImagen}`
            : 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=600&q=80';
        const fecha = item.FechaCreacion ? String(item.FechaCreacion).split(' ')[0] : '';

        return `
            <div class="col-md-4">
                <div class="box-interno overflow-hidden h-100 d-flex flex-column justify-content-between">
                    <div>
                        <div class="position-relative">
                            <img src="${imgSrc}" class="w-100" style="height: 170px; object-fit: cover;" alt="${item.Titulo}">
                            <span class="badge bg-dark bg-opacity-75 position-absolute top-0 end-0 m-2">${fecha}</span>
                        </div>
                        <div class="p-3">
                            <h6 class="fw-bold text-white mb-2">${item.Titulo}</h6>
                            <p class="text-secondary small mb-0">${item.Descripcion ?? ''}</p>
                        </div>
                    </div>
                    <div class="p-3 pt-0 d-flex justify-content-between align-items-center">
                        <div>
                            <span class="text-secondary d-block" style="font-size: 10px;">Precio / Cotización Ref:</span>
                            <strong class="text-success fs-5">${formatearCOP(item.Precio) ?? '$0 COP'}</strong>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function actualizarTotalCotizacionPreview() {
    const mo = Number(document.getElementById('cotizacionManoObra')?.value || 0);
    const mat = Number(document.getElementById('cotizacionMateriales')?.value || 0);
    const totalEl = document.getElementById('cotizacionTotalPreview');

    const total = (Number.isFinite(mo) && mo > 0 ? mo : 0) + (Number.isFinite(mat) && mat > 0 ? mat : 0);
    if (totalEl) {
        totalEl.textContent = `$${total.toLocaleString('es-CO')} COP`;
    }
}

function abrirModalCotizacion(solicitudId) {
    const orden = solicitudesCache.find(s => Number(s.Id) === Number(solicitudId));
    if (!orden) return;

    const modalEl = document.getElementById('modalEmitirCotizacion');
    const idInput = document.getElementById('cotizacionSolicitudId');
    const codigoLabel = document.getElementById('cotizacionOrdenCodigo');
    const clienteLabel = document.getElementById('cotizacionClienteNombre');
    const descLabel = document.getElementById('cotizacionDescripcionOrden');
    const manoObraInput = document.getElementById('cotizacionManoObra');
    const materialesInput = document.getElementById('cotizacionMateriales');
    const detalleInput = document.getElementById('cotizacionDetalle');

    if (idInput) idInput.value = orden.Id;
    if (codigoLabel) codigoLabel.textContent = `#${orden.Id}`;
    if (clienteLabel) clienteLabel.textContent = orden.NombreCliente;
    if (descLabel) descLabel.textContent = orden.DescripcionProblema;

    if (manoObraInput) manoObraInput.value = orden.CostoEstimado ? Number(orden.CostoEstimado) : '';
    if (materialesInput) materialesInput.value = '0';
    if (detalleInput) detalleInput.value = '';

    actualizarTotalCotizacionPreview();

    if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
}

function configurarModalCotizacion() {
    const formCot = document.getElementById('formEmitirCotizacion');
    const moInput = document.getElementById('cotizacionManoObra');
    const matInput = document.getElementById('cotizacionMateriales');

    if (moInput) moInput.addEventListener('input', actualizarTotalCotizacionPreview);
    if (matInput) matInput.addEventListener('input', actualizarTotalCotizacionPreview);

    if (!formCot) return;

    formCot.addEventListener('submit', async (e) => {
        e.preventDefault();

        const solicitudId = Number(document.getElementById('cotizacionSolicitudId')?.value || 0);
        const manoObra = Number(moInput?.value);
        const materiales = Number(matInput?.value || 0);
        const detalle = String(document.getElementById('cotizacionDetalle')?.value || '').trim();
        const btnSubmit = formCot.querySelector('button[type="submit"]');

        if (!Number.isFinite(manoObra) || !Number.isFinite(materiales) || manoObra < 0 || materiales < 0) {
            mostrarFeedbackPantalla('Ingresa valores numéricos positivos para mano de obra y materiales.', 'error');
            return;
        }

        const totalEstimado = manoObra + materiales;
        if (totalEstimado <= 0) {
            mostrarFeedbackPantalla('El valor estimado de la cotización debe ser mayor a $0 COP.', 'error');
            return;
        }

        try {
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Enviando cotización...';
            }

            const res = await fetch(API_COTIZACION, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tecnico_id: tecnicoActualId,
                    solicitud_id: solicitudId,
                    mano_obra: manoObra,
                    materiales: materiales,
                    valor_estimado: totalEstimado,
                    detalle: detalle
                })
            });

            const data = await res.json();
            if (!data.success) {
                throw new Error(data.message || 'No se pudo enviar la cotización.');
            }

            const modalEl = document.getElementById('modalEmitirCotizacion');
            if (modalEl && window.bootstrap) {
                bootstrap.Modal.getInstance(modalEl)?.hide();
            }

            mostrarFeedbackPantalla(data.message, 'success');
            await cargarDashboard(tecnicoActualId);
        } catch (err) {
            mostrarFeedbackPantalla('Error al emitir cotización: ' + err.message, 'error');
        } finally {
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = '<i class="bi bi-send-check me-1"></i> Enviar Cotización al Cliente';
            }
        }
    });
}

function renderizarSolicitudes(solicitudes, tecnicoId) {
    const tbody = document.getElementById('tbodySolicitudes');
    if (!tbody) return;

    if (!Array.isArray(solicitudes) || solicitudes.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center text-secondary py-4">No tienes órdenes asignadas actualmente.</td></tr>`;
        return;
    }

    tbody.innerHTML = solicitudes.map(sol => {
        const valorFormateado = formatearCOP(sol.CostoEstimado);
        const puedeCotizar = sol.Estado !== 'Completado' && sol.Estado !== 'Cancelado';
        const tieneSiguienteEstado = Boolean(sol.SiguienteEstadoBD);

        const bloqueCotizacion = puedeCotizar ? `
            <div class="d-grid gap-1 mb-2">
                <button type="button"
                        class="btn btn-warning btn-sm fw-bold text-dark btn-abrir-cotizacion"
                        data-solicitud-id="${sol.Id}">
                    <i class="bi bi-calculator me-1"></i> ${valorFormateado ? 'Actualizar Cotización' : 'Cotizar (MO + Mat.)'}
                </button>
            </div>
            <form class="form-cotizacion-cop mb-2" data-solicitud-id="${sol.Id}">
                <div class="input-group input-group-sm">
                    <span class="input-group-text bg-dark text-success border-secondary">$</span>
                    <input type="number" min="1000" step="500" name="monto_cop"
                           class="form-control form-control-sm bg-dark text-white border-secondary"
                           placeholder="Valor COP" value="${sol.CostoEstimado ? Number(sol.CostoEstimado) : ''}" required>
                    <button type="submit" class="btn btn-outline-warning btn-sm fw-bold" title="Cotización rápida en COP">
                        OK
                    </button>
                </div>
            </form>
        ` : '';

        const botonAvance = tieneSiguienteEstado ? `
            <button type="button"
                    class="btn btn-primary btn-sm fw-bold w-100 btn-avanzar-estado"
                    data-solicitud-id="${sol.Id}"
                    data-siguiente-etiqueta="${sol.EtiquetaSiguienteEstado}">
                <i class="bi bi-arrow-right-circle me-1"></i> ${sol.EtiquetaSiguienteEstado}
            </button>
        ` : `<span class="badge bg-success bg-opacity-25 text-success w-100 py-2">Flujo Finalizado</span>`;

        return `
            <tr data-orden-id="${sol.Id}">
                <td><span class="badge bg-info bg-opacity-25 text-info">#${sol.Id}</span></td>
                <td>
                    <strong class="d-block text-white">${sol.NombreCliente}</strong>
                    <span class="text-secondary small"><i class="bi bi-wallet2 me-1"></i> ${sol.MetodoPago ?? 'Por acordar'}</span>
                </td>
                <td>
                    <span class="text-info small d-block"><i class="bi bi-tools me-1"></i> ${sol.TipoServicio}</span>
                    <span class="text-secondary small"><i class="bi bi-geo-alt text-danger me-1"></i> ${sol.Direccion ?? 'Local / Taller'}</span>
                </td>
                <td>
                    <strong class="d-block text-white">${sol.DescripcionProblema}</strong>
                    <span class="text-secondary small d-block">Specs: ${sol.Especificaciones ?? 'Ninguna'}</span>
                    <span class="badge bg-warning bg-opacity-25 text-warning border border-warning mt-1">${sol.NivelUrgencia}</span>
                </td>
                <td class="text-secondary small">
                    <i class="bi bi-clock me-1"></i> ${sol.FechaProgramada ?? 'Por definir'}
                </td>
                <td>
                    ${valorFormateado
                        ? `<strong class="text-success">${valorFormateado}</strong>`
                        : `<span class="badge bg-warning bg-opacity-10 text-warning border border-warning">Por Cotizar</span>`
                    }
                </td>
                <td>
                    ${obtenerBadgeEstado(sol.Estado)}
                </td>
                <td style="min-width: 195px;">
                    ${bloqueCotizacion}
                    ${botonAvance}
                </td>
            </tr>
        `;
    }).join('');

    // Evento: Abrir modal con desglose de mano de obra y materiales
    tbody.querySelectorAll('.btn-abrir-cotizacion').forEach(btn => {
        btn.addEventListener('click', () => {
            abrirModalCotizacion(Number(btn.dataset.solicitudId));
        });
    });

    // Evento: Cotización rápida directa en COP
    tbody.querySelectorAll('.form-cotizacion-cop').forEach(formEl => {
        formEl.addEventListener('submit', async (e) => {
            e.preventDefault();
            const solicitudId = Number(formEl.dataset.solicitudId);
            const montoInput = formEl.querySelector('input[name="monto_cop"]');
            const montoCop = Number(montoInput.value);
            const btnSubmit = formEl.querySelector('button[type="submit"]');

            if (!Number.isFinite(montoCop) || montoCop <= 0) {
                mostrarFeedbackPantalla('Ingresa un monto numérico positivo en pesos COP.', 'error');
                return;
            }

            try {
                btnSubmit.disabled = true;
                const res = await fetch(API_COTIZACION, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        tecnico_id: tecnicoId,
                        solicitud_id: solicitudId,
                        valor_estimado: montoCop
                    })
                });
                const data = await res.json();
                if (!data.success) throw new Error(data.message);

                mostrarFeedbackPantalla(data.message, 'success');
                await cargarDashboard(tecnicoId);
            } catch (err) {
                mostrarFeedbackPantalla('Error al cotizar: ' + err.message, 'error');
                btnSubmit.disabled = false;
            }
        });
    });

    // Evento: Avanzar estado (En Camino -> En Domicilio -> Completado)
    tbody.querySelectorAll('.btn-avanzar-estado').forEach(btnEl => {
        btnEl.addEventListener('click', async () => {
            const solicitudId = Number(btnEl.dataset.solicitudId);

            try {
                btnEl.disabled = true;
                const res = await fetch(API_DASHBOARD, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        accion: 'avanzar_estado',
                        tecnico_id: tecnicoId,
                        solicitud_id: solicitudId
                    })
                });
                const data = await res.json();
                if (!data.success) throw new Error(data.message);

                mostrarFeedbackPantalla(data.message, 'success');
                await cargarDashboard(tecnicoId);
            } catch (err) {
                mostrarFeedbackPantalla('No se pudo avanzar el estado: ' + err.message, 'error');
                btnEl.disabled = false;
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacion('panel');
    configurarModalCotizacion();
    const params = new URLSearchParams(window.location.search);
    const tecnicoIdParam = params.get('id');
    await cargarDashboard(tecnicoIdParam);
});