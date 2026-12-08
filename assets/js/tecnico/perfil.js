// assets/js/tecnico/perfil.js
const API_PERFIL = '../../backend/controllers/PerfilTecnicoController.php';
const API_AUTH_PERFIL = '../../backend/controllers/AuthController.php';

function escaparHTML(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}

function mostrarAlertaPerfil(mensaje, tipo = 'success') {
    const contenedor = document.getElementById('feedbackPerfilContainer');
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

async function cargarBarraNavegacionPerfil() {
    const navContainer = document.getElementById('technicianNavContainer');
    if (!navContainer) return;

    try {
        const res = await fetch('_TechnicianNav.html', { credentials: 'same-origin' });
        if (res.ok) {
            navContainer.innerHTML = await res.text();
            navContainer.querySelector('[data-nav="perfil"]')?.classList.add('active');
        }
    } catch (err) {
        console.error('Error cargando _TechnicianNav.html:', err);
    }
}

function pintarFotoPerfil(urlFoto) {
    const imgEl = document.getElementById('perfilFotoImg');
    const iconoEl = document.getElementById('perfilSinFotoIcono');
    if (!imgEl) return;

    const rutaRaw = String(urlFoto || '').trim();
    if (rutaRaw !== '') {
        const rutaBase = rutaRaw.startsWith('http')
            ? rutaRaw
            : `../../${rutaRaw.replace(/^\/+/, '')}`;
        const separador = rutaBase.includes('?') ? '&' : '?';
        imgEl.src = `${rutaBase}${separador}t=${Date.now()}`;
        imgEl.classList.remove('d-none');
        if (iconoEl) iconoEl.classList.add('d-none');
    } else {
        imgEl.removeAttribute('src');
        imgEl.classList.add('d-none');
        if (iconoEl) iconoEl.classList.remove('d-none');
    }
}

function formatearMontoCop(valor) {
    const num = Number(valor);
    if (!Number.isFinite(num) || num <= 0) return null;
    return `$${num.toLocaleString('es-CO')} COP`;
}

function actualizarEstadoDireccionTaller() {
    const chk = document.getElementById('perfilTieneUbicacion');
    const inputDir = document.getElementById('perfilDireccionFisica');
    const ayuda = document.getElementById('perfilDireccionAyuda');
    if (!chk || !inputDir) return;

    const activo = chk.checked;
    inputDir.disabled = !activo;
    inputDir.required = activo;
    if (ayuda) {
        ayuda.textContent = activo
            ? 'Ingresa la dirección comercial exacta que verán tus clientes en tu ficha pública.'
            : 'Activa el interruptor superior si recibes clientes en un taller o local comercial.';
    }
}

function actualizarContadorNotasPerfil() {
    const textarea = document.getElementById('perfilNotasPago');
    const contador = document.getElementById('perfilNotasContador');
    if (!textarea || !contador) return;
    contador.textContent = `${textarea.value.length} / 470`;
}

function pintarResumenTarifas(p) {
    const baseEl = document.getElementById('resumenTarifaBase');
    const horaEl = document.getElementById('resumenTarifaHora');
    const tallerEl = document.getElementById('resumenTallerModalidad');

    if (baseEl) {
        baseEl.textContent = formatearMontoCop(p.PrecioBaseVisita) || '$0 COP';
    }
    if (horaEl) {
        horaEl.textContent = p.TarifaHoraRango || 'Por acordar';
    }
    if (tallerEl) {
        const tieneFisico = Number(p.TieneUbicacionFisica) === 1;
        tallerEl.textContent = tieneFisico
            ? (p.DireccionFisica ? `Taller: ${p.DireccionFisica}` : 'Taller Físico')
            : 'Solo a domicilio';
    }
}

async function cargarPerfilTecnico() {
    try {
        const res = await fetch(API_PERFIL, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || 'No se pudo cargar el perfil.');
        }

        const p = data.perfil || {};

        const navNombreEl = document.getElementById('navUsuarioNombre');
        const nombreResumenEl = document.getElementById('perfilNombreResumen');
        const subtituloEl = document.getElementById('perfilSubtituloResumen');
        const badgeEstadoEl = document.getElementById('perfilEstadoBadge');

        if (navNombreEl) navNombreEl.textContent = p.NombreCompleto || 'Técnico';
        if (nombreResumenEl) nombreResumenEl.textContent = p.NombreCompleto || 'Técnico';
        if (subtituloEl) {
            const esp = p.CategoriaNombre || 'Especialidad por definir';
            const ciu = p.Ciudad || 'Duitama';
            subtituloEl.textContent = `${esp} • ${ciu}`;
        }
        if (badgeEstadoEl) {
            const verificado = p.EstadoVerificacion === 'Verificado';
            badgeEstadoEl.innerHTML = verificado
                ? '<i class="bi bi-patch-check-fill me-1"></i> Cuenta Verificada'
                : `<i class="bi bi-hourglass-split me-1"></i> ${escaparHTML(p.EstadoVerificacion || 'Pendiente de Verificación')}`;
        }

        pintarFotoPerfil(p.UrlFotoPerfil);
        pintarResumenTarifas(p);

        const inputNombre = document.getElementById('perfilNombre');
        const inputCorreo = document.getElementById('perfilCorreo');
        const inputTelefono = document.getElementById('perfilTelefono');
        const inputCiudad = document.getElementById('perfilCiudad');

        if (inputNombre) inputNombre.value = p.NombreCompleto ?? '';
        if (inputCorreo) inputCorreo.value = p.CorreoElectronico ?? '';
        if (inputTelefono) inputTelefono.value = p.Telefono ?? '';
        if (inputCiudad) inputCiudad.value = p.Ciudad ?? '';

        const inputBase = document.getElementById('perfilPrecioBase');
        const inputMin = document.getElementById('perfilTarifaHoraMin');
        const inputMax = document.getElementById('perfilTarifaHoraMax');
        const chkUbicacion = document.getElementById('perfilTieneUbicacion');
        const inputDir = document.getElementById('perfilDireccionFisica');
        const txtNotas = document.getElementById('perfilNotasPago');

        if (inputBase) inputBase.value = p.PrecioBaseVisita !== null && p.PrecioBaseVisita !== undefined ? Number(p.PrecioBaseVisita) : '';
        if (inputMin) inputMin.value = p.TarifaPorHoraMin !== null && p.TarifaPorHoraMin !== undefined ? Number(p.TarifaPorHoraMin) : '';
        if (inputMax) inputMax.value = p.TarifaPorHoraMax !== null && p.TarifaPorHoraMax !== undefined ? Number(p.TarifaPorHoraMax) : '';
        if (chkUbicacion) chkUbicacion.checked = Number(p.TieneUbicacionFisica) === 1;
        if (inputDir) inputDir.value = p.DireccionFisica ?? '';
        if (txtNotas) txtNotas.value = p.NotasExpectativaPago ?? '';

        actualizarEstadoDireccionTaller();
        actualizarContadorNotasPerfil();
    } catch (err) {
        mostrarAlertaPerfil(err.message, 'error');
    }
}

function configurarCambioFotoPerfil() {
    const btnFoto = document.getElementById('btnCambiarFotoPerfil');
    const inputFoto = document.getElementById('inputFotoPerfil');
    if (!btnFoto || !inputFoto) return;

    btnFoto.addEventListener('click', () => inputFoto.click());

    inputFoto.addEventListener('change', async () => {
        const archivo = inputFoto.files?.[0];
        if (!archivo) return;

        const formData = new FormData();
        formData.append('foto', archivo);

        try {
            btnFoto.disabled = true;
            const res = await fetch(`${API_AUTH_PERFIL}?accion=actualizar-foto`, {
                method: 'POST',
                credentials: 'same-origin',
                body: formData
            });
            const data = await res.json();
            if (!data.ok && !data.success) {
                throw new Error(data.mensaje || data.message || 'No se pudo actualizar la foto.');
            }
            mostrarAlertaPerfil(data.mensaje || data.message || 'Foto de perfil actualizada.', 'success');
            await cargarPerfilTecnico();
        } catch (err) {
            mostrarAlertaPerfil(err.message, 'error');
        } finally {
            btnFoto.disabled = false;
            inputFoto.value = '';
        }
    });
}

function configurarFormularioPerfil() {
    const form = document.getElementById('formPerfil');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btnGuardar = document.getElementById('btnActualizarPerfil');
        const payload = {
            nombre: String(document.getElementById('perfilNombre')?.value || '').trim(),
            telefono: String(document.getElementById('perfilTelefono')?.value || '').trim(),
            ciudad: String(document.getElementById('perfilCiudad')?.value || '').trim()
        };

        try {
            if (btnGuardar) {
                btnGuardar.disabled = true;
                btnGuardar.innerHTML = '<i class="bi bi-hourglass-split me-1"></i> Guardando...';
            }

            const res = await fetch(API_PERFIL, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.message || 'No se pudieron actualizar los datos.');
            }

            mostrarAlertaPerfil(data.message || 'Datos actualizados correctamente.', 'success');
            await cargarPerfilTecnico();
        } catch (err) {
            mostrarAlertaPerfil(err.message, 'error');
        } finally {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = '<i class="bi bi-check2-circle me-1"></i> Actualizar Datos';
            }
        }
    });
}

function configurarFormularioTarifasPerfil() {
    const form = document.getElementById('formTarifasPerfil');
    const chkUbicacion = document.getElementById('perfilTieneUbicacion');
    const txtNotas = document.getElementById('perfilNotasPago');

    if (chkUbicacion) {
        chkUbicacion.addEventListener('change', actualizarEstadoDireccionTaller);
    }
    if (txtNotas) {
        txtNotas.addEventListener('input', actualizarContadorNotasPerfil);
    }

    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btnGuardar = document.getElementById('btnGuardarTarifasPerfil');
        const rawBase = String(document.getElementById('perfilPrecioBase')?.value ?? '').trim();
        const rawMin = String(document.getElementById('perfilTarifaHoraMin')?.value ?? '').trim();
        const rawMax = String(document.getElementById('perfilTarifaHoraMax')?.value ?? '').trim();
        const tieneUbicacion = document.getElementById('perfilTieneUbicacion')?.checked ? 1 : 0;
        const direccionFisica = String(document.getElementById('perfilDireccionFisica')?.value || '').trim();
        const notasPago = String(document.getElementById('perfilNotasPago')?.value || '').trim();

        const precioBase = rawBase === '' ? 0 : Number(rawBase);
        const tarifaHoraMin = rawMin === '' ? null : Number(rawMin);
        const tarifaHoraMax = rawMax === '' ? null : Number(rawMax);

        if (!Number.isFinite(precioBase) || precioBase < 0) {
            mostrarAlertaPerfil('La tarifa base de visita debe ser un valor numérico igual o mayor a 0.', 'error');
            return;
        }
        if (tarifaHoraMin !== null && (!Number.isFinite(tarifaHoraMin) || tarifaHoraMin < 0)) {
            mostrarAlertaPerfil('La tarifa horaria mínima debe ser un valor numérico positivo.', 'error');
            return;
        }
        if (tarifaHoraMax !== null && (!Number.isFinite(tarifaHoraMax) || tarifaHoraMax < 0)) {
            mostrarAlertaPerfil('La tarifa horaria máxima debe ser un valor numérico positivo.', 'error');
            return;
        }
        if (tarifaHoraMin !== null && tarifaHoraMax !== null && tarifaHoraMin > 0 && tarifaHoraMax > 0 && tarifaHoraMin > tarifaHoraMax) {
            mostrarAlertaPerfil('La tarifa horaria mínima no puede ser mayor que la tarifa horaria máxima.', 'error');
            return;
        }
        if (tieneUbicacion === 1 && direccionFisica === '') {
            mostrarAlertaPerfil('Ingresa la dirección comercial de tu taller si activas la opción de taller físico.', 'error');
            return;
        }

        const payload = {
            accion: 'actualizar_tarifas',
            precioBase,
            tarifaHoraMin,
            tarifaHoraMax,
            tieneUbicacion,
            direccionFisica,
            notasPago
        };

        try {
            if (btnGuardar) {
                btnGuardar.disabled = true;
                btnGuardar.innerHTML = '<i class="bi bi-hourglass-split me-1"></i> Guardando...';
            }

            const res = await fetch(API_PERFIL, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.message || 'No se pudieron guardar las tarifas.');
            }

            mostrarAlertaPerfil(data.message || 'Tarifas y condiciones actualizadas correctamente.', 'success');
            await cargarPerfilTecnico();
        } catch (err) {
            mostrarAlertaPerfil(err.message, 'error');
        } finally {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = '<i class="bi bi-save me-1"></i> Guardar Tarifas y Condiciones';
            }
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacionPerfil();
    configurarCambioFotoPerfil();
    configurarFormularioPerfil();
    configurarFormularioTarifasPerfil();
    await cargarPerfilTecnico();
});