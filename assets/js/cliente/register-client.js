document.addEventListener('DOMContentLoaded', () => {
    const script = document.querySelector('script[src*="register-client.js"]');
    const API = script
        ? new URL('../../../backend/controllers/AuthController.php', script.src).href
        : '../../../backend/controllers/AuthController.php';

    function configurarTogglePassword(btnId, inputId, iconId) {
        const btn = document.getElementById(btnId);
        const input = document.getElementById(inputId);
        const icon = document.getElementById(iconId);
        if (!btn || !input || !icon) return;

        btn.addEventListener('click', () => {
            const esPassword = input.type === 'password';
            input.type = esPassword ? 'text' : 'password';
            icon.classList.toggle('bi-eye-slash', !esPassword);
            icon.classList.toggle('bi-eye', esPassword);
        });
    }

    configurarTogglePassword('togglePassword', 'password', 'iconPassword');
    configurarTogglePassword('toggleConfirmPassword', 'confirmPassword', 'iconConfirmPassword');

    const formRegister = document.getElementById('formRegister');
    const alertContainer = document.getElementById('alertContainer');
    const btnSubmit = document.getElementById('btnSubmit');
    const btnText = document.getElementById('btnText');
    const btnSpinner = document.getElementById('btnSpinner');

    function mostrarAlerta(mensaje, tipo = 'danger') {
        if (!alertContainer) return;
        alertContainer.innerHTML = `
            <div class="alert alert-${tipo} alert-dismissible fade show border-0" role="alert">
                ${mensaje}
                <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
            </div>
        `;
    }

    function setCargando(cargando, texto = 'Registrar Cuenta') {
        if (btnSubmit) btnSubmit.disabled = cargando;
        if (btnText) btnText.textContent = texto;
        if (btnSpinner) btnSpinner.classList.toggle('d-none', !cargando);
    }

    function limpiarAlmacenamientoLocalObsoleto() {
        ['db_clientes_tecni', 'usuario_activo'].forEach((key) => {
            try { localStorage.removeItem(key); } catch {}
            try { sessionStorage.removeItem(key); } catch {}
        });
    }

    if (!formRegister) return;

    formRegister.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (alertContainer) alertContainer.innerHTML = '';

        const nombre = document.getElementById('nombre')?.value.trim() || '';
        const correo = document.getElementById('correo')?.value.trim().toLowerCase() || '';
        const telefono = (document.getElementById('telefono')?.value || '').replace(/\D/g, '');
        const ciudad = document.getElementById('ciudad')?.value.trim() || '';
        const direccion = document.getElementById('direccion')?.value.trim() || '';
        const password = document.getElementById('password')?.value || '';
        const confirmPassword = document.getElementById('confirmPassword')?.value || '';

        if (!nombre || !correo || !telefono || !ciudad || !direccion || !password || !confirmPassword) {
            mostrarAlerta('Por favor, completa todos los campos obligatorios.');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            mostrarAlerta('El formato del correo electrónico no es válido.');
            return;
        }

        if (!/^[0-9]{7,10}$/.test(telefono)) {
            mostrarAlerta('El teléfono debe tener entre 7 y 10 dígitos numéricos.');
            return;
        }

        if (password.length < 6) {
            mostrarAlerta('La contraseña debe tener al menos 6 caracteres.');
            return;
        }

        if (password !== confirmPassword) {
            mostrarAlerta('Las contraseñas no coinciden.');
            return;
        }

        setCargando(true, 'Registrando...');

        try {
            const res = await fetch(`${API}?accion=registro-cliente`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre, correo, telefono, ciudad, direccion, password })
            });

            const rawText = await res.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch {
                console.error('Respuesta no-JSON del servidor:', rawText);
                throw new Error('RESPUESTA_INVALIDA');
            }

            if (!res.ok || !data.ok) {
                mostrarAlerta(data.mensaje || `Error al registrar (HTTP ${res.status}).`);
                setCargando(false, 'Registrar Cuenta');
                return;
            }

            limpiarAlmacenamientoLocalObsoleto();
            mostrarAlerta(data.mensaje || '¡Registro exitoso! Redirigiendo...', 'success');
            setCargando(true, 'Completado');

            setTimeout(() => {
                window.location.href = 'profile-client.html';
            }, 1200);
        } catch (err) {
            if (err.message === 'RESPUESTA_INVALIDA') {
                mostrarAlerta('El servidor devolvió una respuesta no válida. Revisa la consola o los logs de PHP.');
            } else {
                mostrarAlerta('No se pudo conectar con el servidor. Revisa que Laragon esté encendido.');
            }
            setCargando(false, 'Registrar Cuenta');
        }
    });
});