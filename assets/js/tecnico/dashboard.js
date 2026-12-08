// assets/js/tecnico/dashboard.js
const API_DASHBOARD = '../../backend/controllers/TecnicoDashboardController.php';
const API_AUTH = '../../backend/controllers/AuthController.php';

let tecnicoActualId = null;
let solicitudesCache = [];

function escaparHtml(valor) {
    const div = document.createElement('div');
    div.textContent = valor ?? '';
    return div.innerHTML;
}

function formatearCOP(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero) || numero <= 0) return null;
    return `$${numero.toLocaleString('es-CO')} COP`;
}

function formatearFechaHora(raw) {
    if (!raw) return '';
    const normalizada = String(raw).replace(' ', 'T');
    const fecha = new Date(normalizada);
    if (Number.isNaN(fecha.getTime())) return String(raw);
    return fecha.toLocaleString('es-CO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function actualizarContadorElemento(elementoId, nuevoTexto, animar = false) {
    const el = document.getElementById(elementoId);
    if (!el) return;
    const textoNuevo = String(nuevoTexto ?? '0');
    const cambio = el.textContent !== textoNuevo;
    el.textContent = textoNuevo;

    if (animar && cambio) {
        const card = el.closest('.stat-card');
        if (card) {
            card.classList.remove('stat-updated');
            void card.offsetWidth;
            card.classList.add('stat-updated');
            setTimeout(() => card.classList.remove('stat-updated'), 1100);
        }
    }
}

function actualizarContadoresDashboard(estadisticas = {}, animar = false) {
    if (!estadisticas || typeof estadisticas !== 'object') return;

    const activos = estadisticas.serviciosActivos ?? estadisticas.trabajosEnEjecucion ?? 0;
    const completados = estadisticas.completados ?? 0;

    actualizarContadorElemento('statTotalSolicitudes', estadisticas.totales ?? 0, animar);
    actualizarContadorElemento('statCotizacionesPendientes', estadisticas.cotizacionesPendientes ?? 0, animar);
    actualizarContadorElemento('statServiciosActivos', activos, animar);
    actualizarContadorElemento('statTrabajosEnEjecucion', estadisticas.trabajosEnEjecucion ?? activos, animar);
    actualizarContadorElemento('statServiciosCompletados', completados, animar);
    actualizarContadorElemento('statIngresosMes', `$${Number(estadisticas.ingresosMes || 0).toLocaleString('es-CO')}`, animar);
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
                <span class="small fw-semibold">${escaparHtml(mensaje)}</span>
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
            return '<span class="badge bg-info bg-opacity-25 text-info border border-info rounded-pill"><i class="bi bi-tag-fill me-1"></i>Cotizado</span>';
        case 'Aceptado':
            return '<span class="badge bg-info bg-opacity-25 text-info border border-info rounded-pill"><i class="bi bi-check2-circle me-1"></i>Aceptado</span>';
        case 'En Camino':
            return '<span class="badge bg-primary bg-opacity-25 text-info border border-primary rounded-pill"><i class="bi bi-truck me-1"></i>En Camino</span>';
        case 'En Domicilio':
            return '<span class="badge bg-primary bg-opacity-50 text-white border border-info rounded-pill"><i class="bi bi-house-check-fill me-1"></i>En Domicilio</span>';
        case 'EnProceso':
            return '<span class="badge bg-primary bg-opacity-25 text-info border border-primary rounded-pill">En Ejecución</span>';
        case 'Completado':
            return '<span class="badge bg-success bg-opacity-25 text-success border border-success rounded-pill"><i class="bi bi-patch-check-fill me-1"></i>Completado</span>';
        case 'Cancelado':
            return '<span class="badge bg-danger bg-opacity-25 text-danger border border-danger rounded-pill">Cancelado</span>';
        default:
            return `<span class="badge bg-secondary rounded-pill">${escaparHtml(estado)}</span>`;
    }
}

async function cargarBarraNavegacion(navActiva = 'panel') {
    const contenedorNav = document.getElementById('technicianNavContainer');
    if (!contenedorNav) return;

    try {
        const res = await fetch('_TechnicianNav.html', { credentials: 'same-origin' });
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

function renderizarFotoYServicios(tecnico) {
    // 1. Foto de perfil propia del técnico (vacía al inicio si aún no la subió)
    const fotoEl = document.getElementById('tecnicoFotoPerfil');
    const iconoSinFotoEl = document.getElementById('tecnicoSinFotoIcono');

    if (fotoEl) {
        const rutaRaw = String(tecnico.UrlFotoPerfil || '').trim();
        if (rutaRaw !== '') {
            const rutaBase = rutaRaw.startsWith('http')
                ? rutaRaw
                : `../../${rutaRaw.replace(/^\/+/, '')}`;
            const separador = rutaBase.includes('?') ? '&' : '?';
            fotoEl.src = `${rutaBase}${separador}t=${Date.now()}`;
            fotoEl.classList.remove('d-none');
            if (iconoSinFotoEl) iconoSinFotoEl.classList.add('d-none');
        } else {
            fotoEl.removeAttribute('src');
            fotoEl.classList.add('d-none');
            if (iconoSinFotoEl) iconoSinFotoEl.classList.remove('d-none');
        }
    }

    // 2. Estado de verificación
    const badgeVerif = document.getElementById('badgeVerificacionTecnico');
    if (badgeVerif) {
        const verificado = tecnico.EstadoVerificacion === 'Verificado';
        badgeVerif.innerHTML = verificado
            ? '<i class="bi bi-patch-check-fill me-1"></i> Verificado'
            : `<i class="bi bi-hourglass-split me-1"></i> ${escaparHtml(tecnico.EstadoVerificacion || 'Pendiente')}`;
    }

    // 3. Servicios dinámicos del técnico
    const listaServEl = document.getElementById('listaServiciosTecnico');
    if (listaServEl) {
        const rawServ = String(tecnico.ServiciosOfrecidos || '').trim();
        if (!rawServ) {
            listaServEl.innerHTML = `<span class="text-secondary small">Aún no has registrado servicios. Ve a <strong>Configurar Servicios y Tarifas</strong> para agregarlos.</span>`;
        } else {
            const items = rawServ.split(',').map(s => s.trim()).filter(Boolean);
            listaServEl.innerHTML = items.map(srv => `
                <span class="badge bg-dark border border-secondary text-light py-2 px-3 fw-normal">
                    <i class="bi bi-check2 text-success me-1"></i> ${escaparHtml(srv)}
                </span>
            `).join('');
        }
    }
}

function configurarEdicionFoto() {
    const btnEditar = document.getElementById('btnEditarFotoTecnico');
    const inputFoto = document.getElementById('inputFotoTecnico');
    if (!btnEditar || !inputFoto) return;

    btnEditar.addEventListener('click', () => inputFoto.click());

    inputFoto.addEventListener('change', async () => {
        const archivo = inputFoto.files?.[0];
        if (!archivo) return;

        const formData = new FormData();
        formData.append('foto', archivo);

        try {
            btnEditar.disabled = true;
            const res = await fetch(`${API_AUTH}?accion=actualizar-foto`, {
                method: 'POST',
                credentials: 'same-origin',
                body: formData
            });
            const data = await res.json();
            if (!data.ok) {
                throw new Error(data.mensaje || 'No se pudo actualizar la foto.');
            }
            mostrarFeedbackPantalla(data.mensaje || 'Foto actualizada con éxito.', 'success');
            await cargarDashboard();
        } catch (err) {
            mostrarFeedbackPantalla(err.message, 'error');
        } finally {
            btnEditar.disabled = false;
            inputFoto.value = '';
        }
    });
}

async function cargarDashboard() {
    try {
        const respuesta = await fetch(API_DASHBOARD, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const resultado = await respuesta.json();

        if (!resultado.success) {
            throw new Error(resultado.message || 'No se pudieron cargar los datos del panel.');
        }

        tecnicoActualId = resultado.tecnicoId;
        solicitudesCache = resultado.solicitudes || [];

        const { tecnico, catalogo, solicitudes, estadisticas } = resultado;

        // 1. Perfil del técnico en sesión
        const nombreEl = document.getElementById('tecnicoNombre');
        const especialidadEl = document.getElementById('tecnicoEspecialidad');
        const califEl = document.getElementById('tecnicoCalificacion');
        const expEl = document.getElementById('tecnicoExperiencia');
        const telEl = document.getElementById('tecnicoTelefono');
        const navUsuarioEl = document.getElementById('navUsuarioNombre');

        if (nombreEl) nombreEl.textContent = tecnico.NombreCompleto;
        if (navUsuarioEl) navUsuarioEl.textContent = tecnico.NombreCompleto;
        if (especialidadEl) {
            especialidadEl.textContent = tecnico.ServiciosOfrecidos
                ? `${tecnico.CategoriaNombre} - ${tecnico.ServiciosOfrecidos}`
                : tecnico.CategoriaNombre;
        }
        if (califEl) califEl.textContent = `${Number(tecnico.CalificacionPromedio || 0).toFixed(1)} / 5.0`;
        if (expEl) expEl.textContent = `${Number(tecnico.AnosExperiencia || 0)} Años`;
        if (telEl) telEl.textContent = tecnico.Telefono || 'No registrado';

        renderizarFotoYServicios(tecnico);

        // 2. Ubicación y tarifas
        const dirEl = document.getElementById('direccionTaller');
        const badgeModEl = document.getElementById('badgeModalidad');
        const tarifaBaseEl = document.getElementById('tarifaBaseVisita');
        const tarifaHoraEl = document.getElementById('tarifaHoraMax');
        const notasPagoEl = document.getElementById('notasExpectativaPago');

        const tieneFisico = tecnico.TieneUbicacionFisica == 1;
        if (badgeModEl) {
            badgeModEl.textContent = tieneFisico ? 'Taller Físico Activo' : 'A Domicilio en Duitama';
        }
        if (dirEl) {
            dirEl.textContent = tieneFisico
                ? (tecnico.DireccionFisica || 'Punto físico activo en Duitama')
                : 'Atención a domicilio en Duitama';
        }
        if (tarifaBaseEl) tarifaBaseEl.textContent = formatearCOP(tecnico.PrecioBaseVisita) || '$0 COP';
        if (tarifaHoraEl) tarifaHoraEl.textContent = tecnico.TarifaHoraRango || formatearCOP(tecnico.TarifaPorHoraMax) || 'No definida';
        if (notasPagoEl) {
            if (tecnico.NotasExpectativaPago && String(tecnico.NotasExpectativaPago).trim() !== '') {
                notasPagoEl.textContent = tecnico.NotasExpectativaPago;
            } else {
                notasPagoEl.innerHTML = '<i class="bi bi-info-circle-fill text-info me-1"></i> Configura tus condiciones de cobro y métodos de pago aceptados.';
            }
        }

        // 3. Contadores en tiempo real
        actualizarContadoresDashboard(estadisticas, false);

        // 4. Catálogo y solicitudes
        renderizarCatalogo(catalogo);
        renderizarSolicitudes(solicitudes, tecnicoActualId);
    } catch (error) {
        console.error('Error al cargar el panel:', error);
        mostrarFeedbackPantalla(error.message, 'error');
        const tbody = document.getElementById('tbodySolicitudes');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-3">${escaparHtml(error.message)}</td></tr>`;
        }
    }
}

function renderizarCatalogo(catalogo) {
    const contenedor = document.getElementById('gridCatalogoPanel');
    if (!contenedor) return;

    if (!Array.isArray(catalogo) || catalogo.length === 0) {
        contenedor.innerHTML = `<div class="col-12"><p class="text-secondary text-center py-3 mb-0">Aún no tienes trabajos publicados en tu catálogo.</p></div>`;
        return;
    }

    contenedor.innerHTML = catalogo.map(item => {
        const imgSrc = item.UrlImagen
            ? `../../${String(item.UrlImagen).replace(/^\/+/, '')}`
            : 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=600&q=80';
        const fecha = item.FechaCreacion ? String(item.FechaCreacion).split(' ')[0] : '';

        return `
            <div class="col-md-4">
                <div class="box-interno overflow-hidden h-100 d-flex flex-column justify-content-between">
                    <div>
                        <div class="position-relative">
                            <img src="${escaparHtml(imgSrc)}" class="w-100" style="height: 170px; object-fit: cover;" alt="${escaparHtml(item.Titulo)}">
                            <span class="badge bg-dark bg-opacity-75 position-absolute top-0 end-0 m-2">${escaparHtml(fecha)}</span>
                        </div>
                        <div class="p-3">
                            <h6 class="fw-bold text-white mb-2">${escaparHtml(item.Titulo)}</h6>
                            <p class="text-secondary small mb-0">${escaparHtml(item.Descripcion ?? '')}</p>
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

async function enviarCotizacionApi(solicitudId, montoCop, nota = '') {
    const res = await fetch(API_DASHBOARD, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            accion: 'cotizar',
            solicitud_id: solicitudId,
            monto_cop: montoCop,
            nota
        })
    });
    const data = await res.json();
    if (!data.success) {
        throw new Error(data.message || 'No se pudo enviar la cotización.');
    }
    if (data.estadisticas) {
        actualizarContadoresDashboard(data.estadisticas, true);
    }
    return data;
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

            const data = await enviarCotizacionApi(solicitudId, totalEstimado, detalle);

            const modalEl = document.getElementById('modalEmitirCotizacion');
            if (modalEl && window.bootstrap) {
                bootstrap.Modal.getInstance(modalEl)?.hide();
            }

            mostrarFeedbackPantalla(data.message, 'success');
            await cargarDashboard();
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

function obtenerIndiceEtapaFlujo(estadoRaw) {
    const estado = String(estadoRaw || 'Pendiente').trim();
    switch (estado) {
        case 'Pendiente':
            return 0;
        case 'Cotizado':
        case 'Aceptado':
            return 1;
        case 'En Camino':
            return 2;
        case 'En Domicilio':
        case 'EnProceso':
            return 3;
        case 'Completado':
            return 4;
        default:
            return -1;
    }
}

function renderizarFlujoSecuencial(sol) {
    const estado = String(sol.Estado || 'Pendiente').trim();
    if (estado === 'Cancelado') {
        return `<span class="badge bg-danger bg-opacity-25 text-danger w-100 py-2">Orden Cancelada</span>`;
    }

    const etapaActual = obtenerIndiceEtapaFlujo(estado);
    const pasos = [
        { indice: 1, estado: 'Cotizado',     etiqueta: '1. Cotizado',     icono: 'bi-tag-fill',         claseActiva: 'btn-warning text-dark' },
        { indice: 2, estado: 'En Camino',    etiqueta: '2. En Camino',    icono: 'bi-truck',            claseActiva: 'btn-primary' },
        { indice: 3, estado: 'En Domicilio', etiqueta: '3. En Domicilio', icono: 'bi-house-check-fill', claseActiva: 'btn-info text-dark' },
        { indice: 4, estado: 'Completado',   etiqueta: '4. Completado',   icono: 'bi-check-circle-fill',claseActiva: 'btn-success' }
    ];

    const botonesHtml = pasos.map(paso => {
        const completado = etapaActual >= paso.indice;
        const esSiguiente = etapaActual === (paso.indice - 1);

        if (completado) {
            return `
                <button type="button" class="btn btn-step btn-step-done" disabled title="Etapa completada">
                    <span><i class="bi bi-check-circle-fill me-1"></i>${paso.etiqueta}</span>
                    <i class="bi bi-check2"></i>
                </button>
            `;
        }

        if (esSiguiente) {
            if (paso.estado === 'Cotizado') {
                return `
                    <button type="button"
                            class="btn btn-step btn-step-active ${paso.claseActiva} btn-abrir-cotizacion"
                            data-solicitud-id="${Number(sol.Id)}"
                            title="Emitir cotización para avanzar a Cotizado">
                        <span><i class="bi ${paso.icono} me-1"></i>${paso.etiqueta}</span>
                        <i class="bi bi-arrow-right-short fs-6"></i>
                    </button>
                `;
            }

            return `
                <button type="button"
                        class="btn btn-step btn-step-active ${paso.claseActiva} btn-avanzar-estado"
                        data-solicitud-id="${Number(sol.Id)}"
                        data-siguiente-estado="${escaparHtml(paso.estado)}"
                        title="Marcar orden como ${escaparHtml(paso.estado)}">
                    <span><i class="bi ${paso.icono} me-1"></i>${paso.etiqueta}</span>
                    <i class="bi bi-arrow-right-short fs-6"></i>
                </button>
            `;
        }

        return `
            <button type="button" class="btn btn-step btn-step-locked" disabled title="Completa el paso anterior primero">
                <span><i class="bi ${paso.icono} me-1"></i>${paso.etiqueta}</span>
                <i class="bi bi-lock-fill"></i>
            </button>
        `;
    }).join('');

    const cierreHtml = (estado === 'Completado' && sol.CompletedAt)
        ? `<div class="completed-at-pill text-center mt-1"><i class="bi bi-calendar2-check me-1"></i>Cerrado: ${escaparHtml(formatearFechaHora(sol.CompletedAt))}</div>`
        : '';

    return `<div class="workflow-steps" data-flujo-solicitud="${Number(sol.Id)}">${botonesHtml}${cierreHtml}</div>`;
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
        const fechaCierreHtml = (sol.Estado === 'Completado' && sol.CompletedAt)
            ? `<div class="completed-at-pill mt-1 d-inline-block"><i class="bi bi-clock-history me-1"></i>${escaparHtml(formatearFechaHora(sol.CompletedAt))}</div>`
            : '';

        const bloqueCotizacion = puedeCotizar ? `
            <div class="d-grid gap-1 mb-2">
                <button type="button"
                        class="btn btn-warning btn-sm fw-bold text-dark btn-abrir-cotizacion"
                        data-solicitud-id="${Number(sol.Id)}">
                    <i class="bi bi-calculator me-1"></i> ${valorFormateado ? 'Actualizar Cotización' : 'Cotizar (MO + Mat.)'}
                </button>
            </div>
            <form class="form-cotizacion-cop mb-2" data-solicitud-id="${Number(sol.Id)}">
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

        return `
            <tr data-orden-id="${Number(sol.Id)}">
                <td><span class="badge bg-info bg-opacity-25 text-info">#${Number(sol.Id)}</span></td>
                <td>
                    <strong class="d-block text-white">${escaparHtml(sol.NombreCliente)}</strong>
                    <span class="text-secondary small"><i class="bi bi-wallet2 me-1"></i> ${escaparHtml(sol.MetodoPago ?? 'Por acordar')}</span>
                </td>
                <td>
                    <span class="text-info small d-block"><i class="bi bi-tools me-1"></i> ${escaparHtml(sol.TipoServicio)}</span>
                    <span class="text-secondary small"><i class="bi bi-geo-alt text-danger me-1"></i> ${escaparHtml(sol.Direccion ?? 'Local / Taller')}</span>
                </td>
                <td>
                    <strong class="d-block text-white">${escaparHtml(sol.DescripcionProblema)}</strong>
                    <span class="text-secondary small d-block">Specs: ${escaparHtml(sol.Especificaciones ?? 'Ninguna')}</span>
                    <span class="badge bg-warning bg-opacity-25 text-warning border border-warning mt-1">${escaparHtml(sol.NivelUrgencia)}</span>
                </td>
                <td class="text-secondary small">
                    <i class="bi bi-clock me-1"></i> ${escaparHtml(sol.FechaProgramada ?? 'Por definir')}
                </td>
                <td>
                    ${valorFormateado
                        ? `<strong class="text-success">${valorFormateado}</strong>`
                        : `<span class="badge bg-warning bg-opacity-10 text-warning border border-warning">Por Cotizar</span>`
                    }
                </td>
                <td>
                    ${obtenerBadgeEstado(sol.Estado)}
                    ${fechaCierreHtml}
                </td>
                <td style="min-width: 225px;">
                    ${bloqueCotizacion}
                    ${renderizarFlujoSecuencial(sol)}
                </td>
            </tr>
        `;
    }).join('');

    tbody.querySelectorAll('.btn-abrir-cotizacion').forEach(btn => {
        btn.addEventListener('click', () => {
            abrirModalCotizacion(Number(btn.dataset.solicitudId));
        });
    });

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
                const data = await enviarCotizacionApi(solicitudId, montoCop);
                mostrarFeedbackPantalla(data.message, 'success');
                await cargarDashboard();
            } catch (err) {
                mostrarFeedbackPantalla('Error al cotizar: ' + err.message, 'error');
                btnSubmit.disabled = false;
            }
        });
    });

    tbody.querySelectorAll('.btn-avanzar-estado').forEach(btnEl => {
        btnEl.addEventListener('click', async () => {
            const solicitudId = Number(btnEl.dataset.solicitudId);
            const estadoObjetivo = String(btnEl.dataset.siguienteEstado || '');
            const contenidoOriginal = btnEl.innerHTML;

            try {
                btnEl.disabled = true;
                btnEl.innerHTML = '<span><span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Actualizando...</span>';

                const res = await fetch(API_DASHBOARD, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        accion: 'avanzar_estado',
                        solicitud_id: solicitudId,
                        estado_objetivo: estadoObjetivo
                    })
                });
                const data = await res.json();
                if (!data.success) throw new Error(data.message || 'Error al actualizar el estado.');

                if (data.estadisticas) {
                    actualizarContadoresDashboard(data.estadisticas, true);
                }

                mostrarFeedbackPantalla(data.message, 'success');
                await cargarDashboard();
            } catch (err) {
                mostrarFeedbackPantalla('No se pudo avanzar el estado: ' + err.message, 'error');
                btnEl.disabled = false;
                btnEl.innerHTML = contenidoOriginal;
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacion('panel');
    configurarModalCotizacion();
    configurarEdicionFoto();
    await cargarDashboard();
});