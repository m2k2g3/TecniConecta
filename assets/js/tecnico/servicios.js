// assets/js/tecnico/servicios.js
const API_SERVICIOS = '../../backend/controllers/ServiciosTecnicoController.php';

function escaparHTML(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}

function mostrarAlertaServicios(mensaje, tipo = 'success') {
    const contenedor = document.getElementById('feedbackServiciosContainer');
    if (!contenedor) {
        alert(mensaje);
        return;
    }

    const clase = tipo === 'success'
        ? 'alert-success border-success text-success bg-success bg-opacity-10'
        : 'alert-danger border-danger text-danger bg-danger bg-opacity-10';

    const icono = tipo === 'success'
        ? '<i class="bi bi-check-circle-fill me-2 fs-5"></i>'
        : '<i class="bi bi-exclamation-triangle-fill me-2 fs-5"></i>';

    contenedor.innerHTML = `
        <div class="alert ${clase} d-flex align-items-center justify-content-between p-3 rounded-3 mb-4" role="alert">
            <div class="d-flex align-items-center">
                ${icono}
                <span class="small fw-semibold">${escaparHTML(mensaje)}</span>
            </div>
            <button type="button" class="btn-close btn-close-white" onclick="this.parentElement.remove()" aria-label="Cerrar"></button>
        </div>
    `;
}

async function cargarBarraNavegacionServicios() {
    const navContainer = document.getElementById('technicianNavContainer');
    if (!navContainer) return;

    try {
        const res = await fetch('_TechnicianNav.html', { credentials: 'same-origin' });
        if (res.ok) {
            navContainer.innerHTML = await res.text();
            navContainer.querySelector('[data-nav="servicios"]')?.classList.add('active');
        }
    } catch (err) {
        console.error('Error cargando _TechnicianNav.html:', err);
    }
}

function actualizarEstadoDireccionServicios() {
    const chk = document.getElementById('tieneUbicacion');
    const inputDir = document.getElementById('direccionFisica');
    if (!chk || !inputDir) return;
    inputDir.disabled = !chk.checked;
    inputDir.required = chk.checked;
}

async function cargarConfiguracionServicios() {
    try {
        const res = await fetch(API_SERVICIOS, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || 'No se pudo cargar la configuración.');
        }

        const navUsuarioEl = document.getElementById('navUsuarioNombre');
        if (navUsuarioEl && data.nombreUsuario) {
            navUsuarioEl.textContent = data.nombreUsuario;
        }

        const cfg = data.configuracion || {};
        const chkUbicacion = document.getElementById('tieneUbicacion');
        const inputDir = document.getElementById('direccionFisica');
        const txtServicios = document.getElementById('serviciosOfrecidos');
        const inputBase = document.getElementById('precioBase');
        const inputHoraMin = document.getElementById('tarifaHoraMin');
        const inputHora = document.getElementById('tarifaHora');
        const txtNotas = document.getElementById('notasPago');

        if (chkUbicacion) chkUbicacion.checked = Number(cfg.TieneUbicacionFisica) === 1;
        if (inputDir) inputDir.value = cfg.DireccionFisica ?? '';
        if (txtServicios) txtServicios.value = cfg.ServiciosOfrecidos ?? '';
        if (inputBase) inputBase.value = cfg.PrecioBaseVisita !== null && cfg.PrecioBaseVisita !== undefined ? Number(cfg.PrecioBaseVisita) : '';
        if (inputHoraMin) inputHoraMin.value = cfg.TarifaPorHoraMin !== null && cfg.TarifaPorHoraMin !== undefined ? Number(cfg.TarifaPorHoraMin) : '';
        if (inputHora) inputHora.value = cfg.TarifaPorHoraMax !== null && cfg.TarifaPorHoraMax !== undefined ? Number(cfg.TarifaPorHoraMax) : '';
        if (txtNotas) txtNotas.value = cfg.NotasExpectativaPago ?? '';
        actualizarEstadoDireccionServicios();
    } catch (err) {
        mostrarAlertaServicios(err.message, 'error');
    }
}

function configurarFormularioServicios() {
    const form = document.getElementById('formServicios');
    const chkUbicacion = document.getElementById('tieneUbicacion');
    if (chkUbicacion) {
        chkUbicacion.addEventListener('change', actualizarEstadoDireccionServicios);
    }
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btnGuardar = document.getElementById('btnGuardarServicios');
        const rawBase = String(document.getElementById('precioBase')?.value ?? '').trim();
        const rawMin = String(document.getElementById('tarifaHoraMin')?.value ?? '').trim();
        const rawMax = String(document.getElementById('tarifaHora')?.value ?? '').trim();

        const payload = {
            tieneUbicacion: document.getElementById('tieneUbicacion')?.checked ? 1 : 0,
            direccionFisica: String(document.getElementById('direccionFisica')?.value || '').trim(),
            serviciosOfrecidos: String(document.getElementById('serviciosOfrecidos')?.value || '').trim(),
            precioBase: rawBase === '' ? 0 : Number(rawBase),
            tarifaHoraMin: rawMin === '' ? null : Number(rawMin),
            tarifaHoraMax: rawMax === '' ? null : Number(rawMax),
            notasPago: String(document.getElementById('notasPago')?.value || '').trim()
        };

        try {
            if (btnGuardar) {
                btnGuardar.disabled = true;
                btnGuardar.innerHTML = '<i class="bi bi-hourglass-split me-1"></i> Guardando...';
            }

            const res = await fetch(API_SERVICIOS, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.message || 'No se pudo guardar la configuración.');
            }

            mostrarAlertaServicios(data.message || 'Configuración guardada correctamente.', 'success');
            await cargarConfiguracionServicios();
        } catch (err) {
            mostrarAlertaServicios(err.message, 'error');
        } finally {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = '<i class="bi bi-save me-1"></i> Guardar Configuración';
            }
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacionServicios();
    configurarFormularioServicios();
    await cargarConfiguracionServicios();
});