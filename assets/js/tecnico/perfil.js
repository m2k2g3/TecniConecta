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

        const inputNombre = document.getElementById('perfilNombre');
        const inputCorreo = document.getElementById('perfilCorreo');
        const inputTelefono = document.getElementById('perfilTelefono');
        const inputCiudad = document.getElementById('perfilCiudad');

        if (inputNombre) inputNombre.value = p.NombreCompleto ?? '';
        if (inputCorreo) inputCorreo.value = p.CorreoElectronico ?? '';
        if (inputTelefono) inputTelefono.value = p.Telefono ?? '';
        if (inputCiudad) inputCiudad.value = p.Ciudad ?? '';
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

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacionPerfil();
    configurarCambioFotoPerfil();
    configurarFormularioPerfil();
    await cargarPerfilTecnico();
});