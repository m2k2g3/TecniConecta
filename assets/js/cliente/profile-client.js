/**
 * =====================================================================
 * GESTIÓN DE PERFIL Y ACTUALIZACIÓN DE DATOS - TECNICONECTA
 * Módulo de Cliente
 * =====================================================================
 */

document.addEventListener('DOMContentLoaded', () => {
    const API = '../../backend/controllers/AuthController.php';
    const STALE_KEYS = ['db_clientes_tecni', 'usuario_activo'];

    // Elementos del DOM - Alertas
    const alertContainer = document.getElementById('alertContainer');

    // Elementos del DOM - Resumen de Perfil (Columna Izquierda)
    const avatarImg = document.getElementById('avatarImg');
    const avatarPlaceholder = document.getElementById('avatarPlaceholder');
    const inputAvatar = document.getElementById('inputAvatar');
    const resumenNombre = document.getElementById('resumenNombre');
    const resumenCorreo = document.getElementById('resumenCorreo');
    const resumenTelefono = document.getElementById('resumenTelefono');
    const resumenCiudad = document.getElementById('resumenCiudad');
    const resumenDireccion = document.getElementById('resumenDireccion');

    // Elementos del DOM - Formulario de Datos Personales
    const formPerfil = document.getElementById('formPerfil');
    const inputNombre = document.getElementById('nombre');
    const inputCorreo = document.getElementById('correo');
    const inputTelefono = document.getElementById('telefono');
    const inputCiudad = document.getElementById('ciudad');
    const inputDireccion = document.getElementById('direccion');
    const btnGuardarDatos = document.getElementById('btnGuardarDatos');
    const btnGuardarText = document.getElementById('btnGuardarText');
    const btnGuardarSpinner = document.getElementById('btnGuardarSpinner');

    // Elementos del DOM - Formulario de Actualización de Correo (HU-7)
    const formCorreo = document.getElementById('formCorreo');
    const correoActualDisplay = document.getElementById('correoActualDisplay');
    const inputNuevoCorreo = document.getElementById('nuevoCorreo');
    const inputPassConfirmCorreo = document.getElementById('passwordConfirmCorreo');
    const btnCambiarCorreo = document.getElementById('btnCambiarCorreo');
    const btnCorreoText = document.getElementById('btnCorreoText');
    const btnCorreoSpinner = document.getElementById('btnCorreoSpinner');

    // Elementos del DOM - Formulario de Contraseña
    const formPassword = document.getElementById('formPassword');
    const inputPassActual = document.getElementById('passwordActual');
    const inputPassNuevo = document.getElementById('passwordNuevo');
    const inputPassConfirm = document.getElementById('passwordConfirm');
    const btnCambiarPass = document.getElementById('btnCambiarPass');
    const btnPassText = document.getElementById('btnPassText');
    const btnPassSpinner = document.getElementById('btnPassSpinner');

    // Elementos del DOM - Eliminación permanente de cuenta
    const formEliminarCuenta = document.getElementById('formEliminarCuenta');
    const inputConfirmarTexto = document.getElementById('confirmarTextoEliminar');
    const inputPassEliminar = document.getElementById('passwordEliminarCuenta');
    const checkAceptoBorrado = document.getElementById('checkAceptoBorrado');
    const alertModalEliminar = document.getElementById('alertModalEliminar');
    const btnConfirmarEliminar = document.getElementById('btnConfirmarEliminar');
    const btnEliminarText = document.getElementById('btnEliminarText');
    const btnEliminarSpinner = document.getElementById('btnEliminarSpinner');

    // Botones de mostrar/ocultar contraseña
    configurarTogglePassword('togglePassCorreo', 'passwordConfirmCorreo', 'iconPassCorreo');
    configurarTogglePassword('togglePassActual', 'passwordActual', 'iconPassActual');
    configurarTogglePassword('togglePassNuevo', 'passwordNuevo', 'iconPassNuevo');
    configurarTogglePassword('togglePassConfirm', 'passwordConfirm', 'iconPassConfirm');
    configurarTogglePassword('togglePassEliminar', 'passwordEliminarCuenta', 'iconPassEliminar');

    // Botón de salir
    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
        btnLogout.addEventListener('click', cerrarSesion);
    }

    let usuarioActual = null;

    function limpiarAlmacenamientoLocalObsoleto() {
        STALE_KEYS.forEach((key) => {
            try { localStorage.removeItem(key); } catch {}
            try { sessionStorage.removeItem(key); } catch {}
        });
    }

    async function llamarApi(accion, opciones = {}) {
        const resp = await fetch(`${API}?accion=${encodeURIComponent(accion)}`, {
            credentials: 'same-origin',
            ...opciones,
        });

        let data = {};
        try {
            data = await resp.json();
        } catch {
            data = { ok: false, mensaje: 'Respuesta inválida del servidor.' };
        }

        return { resp, data };
    }

    limpiarAlmacenamientoLocalObsoleto();
    iniciarModulo();

    async function iniciarModulo() {
        try {
            const { resp, data } = await llamarApi('perfil');
            if (!resp.ok || !data.ok || !data.usuario) {
                window.location.replace('../login.html');
                return;
            }
            usuarioActual = data.usuario;
            renderizarDatosEnVista(usuarioActual);
        } catch (err) {
            console.error('Error al cargar el perfil:', err);
            mostrarAlerta('No se pudo cargar tu perfil desde el servidor. Verifica tu conexión.', 'danger');
        }
    }

    function renderizarDatosEnVista(user) {
        if (!user) return;

        resumenNombre.textContent = user.nombre || 'Sin nombre';
        resumenCorreo.textContent = user.correo || 'Sin correo';
        resumenTelefono.textContent = user.telefono || '--';
        resumenCiudad.textContent = user.ciudad || '--';
        resumenDireccion.textContent = user.direccion || '--';

        inputNombre.value = user.nombre || '';
        inputCorreo.value = user.correo || '';
        if (correoActualDisplay) {
            correoActualDisplay.value = user.correo || '';
        }
        inputTelefono.value = user.telefono || '';
        inputCiudad.value = user.ciudad || '';
        inputDireccion.value = user.direccion || '';

        actualizarAvatarUI(user.nombre, user.fotoPerfil);
    }

    function resolverRutaFoto(urlFoto) {
        const ruta = (urlFoto || '').trim();
        if (!ruta) return '';
        if (/^(https?:|data:|blob:|\/|\.\.\/)/.test(ruta)) {
          return `${ruta}${ruta.includes('?') ? '&' : '?'}v=${Date.now()}`;
        }
        return `../../${ruta}?v=${Date.now()}`;
    }

    function actualizarAvatarUI(nombre, urlFoto) {
        const src = resolverRutaFoto(urlFoto);
        if (src !== '') {
            avatarImg.src = src;
            avatarImg.classList.remove('d-none');
            avatarPlaceholder.classList.add('d-none');
        } else {
            avatarImg.src = '';
            avatarImg.classList.add('d-none');
            avatarPlaceholder.classList.remove('d-none');

            const partes = (nombre || 'TC').trim().split(/\s+/);
            let iniciales = 'TC';
            if (partes.length === 1 && partes[0].length > 0) {
                iniciales = partes[0].substring(0, 2).toUpperCase();
            } else if (partes.length >= 2) {
                iniciales = (partes[0][0] + partes[1][0]).toUpperCase();
            }
            avatarPlaceholder.textContent = iniciales;
        }
    }

    if (inputAvatar) {
        inputAvatar.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp'];
            if (!tiposPermitidos.includes(file.type)) {
                mostrarAlerta('Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP.', 'warning');
                inputAvatar.value = '';
                return;
            }

            const maxBytes = 3 * 1024 * 1024;
            if (file.size > maxBytes) {
                mostrarAlerta('La imagen supera el límite de 3MB. Por favor selecciona una imagen más ligera.', 'warning');
                inputAvatar.value = '';
                return;
            }

            const vistaPrevia = URL.createObjectURL(file);
            avatarImg.src = vistaPrevia;
            avatarImg.classList.remove('d-none');
            avatarPlaceholder.classList.add('d-none');

            const formData = new FormData();
            formData.append('foto', file);

            try {
                const { resp, data } = await llamarApi('actualizar-foto', {
                    method: 'POST',
                    body: formData,
                });

                if (resp.status === 401) {
                    window.location.replace('../login.html');
                    return;
                }

                if (!resp.ok || !data.ok) {
                    mostrarAlerta(data.mensaje || 'No se pudo actualizar la fotografía.', 'danger');
                    return;
                }

                if (usuarioActual) {
                    usuarioActual.fotoPerfil = data.fotoPerfil || '';
                    actualizarAvatarUI(usuarioActual.nombre, usuarioActual.fotoPerfil);
                    try {
                        localStorage.setItem('tecni_avatar_url', usuarioActual.fotoPerfil);
                    } catch {}
                    window.dispatchEvent(new CustomEvent('perfil:avatar-actualizado', {
                        detail: { fotoPerfil: usuarioActual.fotoPerfil }
                    }));
                }
                mostrarAlerta(data.mensaje || '¡Fotografía de perfil actualizada con éxito!', 'success');
            } catch {
                mostrarAlerta('Error de conexión al subir la fotografía.', 'danger');
            } finally {
                URL.revokeObjectURL(vistaPrevia);
                inputAvatar.value = '';
            }
        });
    }

    if (formPerfil) {
        formPerfil.addEventListener('submit', async (e) => {
            e.preventDefault();
            alertContainer.innerHTML = '';

            const nombre = inputNombre.value.trim();
            const telefono = inputTelefono.value.trim();
            const ciudad = inputCiudad.value.trim();
            const direccion = inputDireccion.value.trim();

            if (!nombre || !telefono || !ciudad || !direccion) {
                mostrarAlerta('Todos los campos marcados con asterisco (*) son obligatorios.', 'danger');
                return;
            }

            if (!/^[0-9]{7,10}$/.test(telefono)) {
                mostrarAlerta('El número de teléfono debe contener entre 7 y 10 dígitos numéricos.', 'warning');
                return;
            }

            activarBotonCarga(btnGuardarDatos, btnGuardarText, btnGuardarSpinner, 'Guardando...');

            try {
                const { resp, data } = await llamarApi('actualizar-perfil', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nombre, telefono, ciudad, direccion }),
                });

                if (resp.status === 401) {
                    window.location.replace('../login.html');
                    return;
                }

                if (!resp.ok || !data.ok) {
                    mostrarAlerta(data.mensaje || 'No se pudieron guardar los cambios.', 'danger');
                    return;
                }

                usuarioActual = data.usuario || { ...usuarioActual, nombre, telefono, ciudad, direccion };
                renderizarDatosEnVista(usuarioActual);
                mostrarAlerta(data.mensaje || '¡Tus datos personales han sido actualizados exitosamente!', 'success');
            } catch {
                mostrarAlerta('Error de conexión al guardar los datos personales.', 'danger');
            } finally {
                restaurarBotonCarga(btnGuardarDatos, btnGuardarText, btnGuardarSpinner, 'Guardar Datos');
            }
        });
    }

    if (formCorreo) {
        formCorreo.addEventListener('submit', async (e) => {
            e.preventDefault();
            alertContainer.innerHTML = '';

            const nuevoCorreo = inputNuevoCorreo.value.trim().toLowerCase();
            const passwordConfirm = inputPassConfirmCorreo.value;

            if (!nuevoCorreo || !passwordConfirm) {
                mostrarAlerta('Por favor completa el nuevo correo y tu contraseña actual para confirmar.', 'danger');
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevoCorreo)) {
                mostrarAlerta('El formato del nuevo correo electrónico no es válido.', 'warning');
                return;
            }

            if (usuarioActual && nuevoCorreo === (usuarioActual.correo || '').toLowerCase()) {
                mostrarAlerta('El nuevo correo no puede ser igual al correo que ya tienes registrado.', 'info');
                return;
            }

            activarBotonCarga(btnCambiarCorreo, btnCorreoText, btnCorreoSpinner, 'Verificando...');

            try {
                const { resp, data } = await llamarApi('cambiar-correo', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nuevoCorreo, passwordActual: passwordConfirm }),
                });

                if (!resp.ok || !data.ok) {
                    mostrarAlerta(data.mensaje || 'No se pudo actualizar el correo electrónico.', 'danger');
                    return;
                }

                if (usuarioActual) {
                    usuarioActual.correo = data.nuevoCorreo || nuevoCorreo;
                    renderizarDatosEnVista(usuarioActual);
                }
                formCorreo.reset();
                mostrarAlerta(data.mensaje || `¡Correo electrónico actualizado con éxito a "${nuevoCorreo}"!`, 'success');
            } catch {
                mostrarAlerta('Error de conexión al actualizar el correo electrónico.', 'danger');
            } finally {
                restaurarBotonCarga(btnCambiarCorreo, btnCorreoText, btnCorreoSpinner, 'Actualizar Correo');
            }
        });
    }

    if (formPassword) {
        formPassword.addEventListener('submit', async (e) => {
            e.preventDefault();
            alertContainer.innerHTML = '';

            const passActual = inputPassActual.value;
            const passNuevo = inputPassNuevo.value;
            const passConfirm = inputPassConfirm.value;

            if (!passActual || !passNuevo || !passConfirm) {
                mostrarAlerta('Por favor completa todos los campos de contraseña.', 'danger');
                return;
            }

            if (passNuevo.length < 6) {
                mostrarAlerta('La nueva contraseña debe tener como mínimo 6 caracteres.', 'warning');
                return;
            }

            if (passNuevo !== passConfirm) {
                mostrarAlerta('La nueva contraseña y su confirmación no coinciden.', 'warning');
                return;
            }

            if (passNuevo === passActual) {
                mostrarAlerta('La nueva contraseña no puede ser idéntica a la anterior.', 'info');
                return;
            }

            activarBotonCarga(btnCambiarPass, btnPassText, btnPassSpinner, 'Actualizando...');

            try {
                const { resp, data } = await llamarApi('cambiar-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        passwordActual: passActual,
                        passwordNuevo: passNuevo,
                        passwordConfirm: passConfirm,
                    }),
                });

                if (!resp.ok || !data.ok) {
                    mostrarAlerta(data.mensaje || 'No se pudo actualizar la contraseña.', 'danger');
                    return;
                }

                formPassword.reset();
                mostrarAlerta(data.mensaje || '¡Contraseña cambiada exitosamente!', 'success');
            } catch {
                mostrarAlerta('Error de conexión al actualizar la contraseña.', 'danger');
            } finally {
                restaurarBotonCarga(btnCambiarPass, btnPassText, btnPassSpinner, 'Actualizar Contraseña');
            }
        });
    }

    async function cerrarSesion() {
        limpiarAlmacenamientoLocalObsoleto();
        mostrarAlerta('Sesión cerrada correctamente. Redirigiendo...', 'info');
        if (typeof window.cerrarSesion === 'function' && window.cerrarSesion !== cerrarSesion) {
            try {
                await window.cerrarSesion();
                return;
            } catch (e) {
                console.error(e);
            }
        }
        try {
            await llamarApi('logout', { method: 'POST' });
        } catch {}
        window.location.replace('../login.html');
    }

    if (formEliminarCuenta) {
        formEliminarCuenta.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (alertModalEliminar) alertModalEliminar.innerHTML = '';

            const textoConfirmacion = (inputConfirmarTexto.value || '').trim().toUpperCase();
            const password = inputPassEliminar.value || '';

            if (textoConfirmacion !== 'ELIMINAR') {
                mostrarAlertaModalEliminar('Debes escribir exactamente <strong>ELIMINAR</strong> para confirmar.');
                return;
            }
            if (!password) {
                mostrarAlertaModalEliminar('Ingresa tu contraseña actual para autorizar el borrado.');
                return;
            }
            if (!checkAceptoBorrado.checked) {
                mostrarAlertaModalEliminar('Debes marcar la casilla de confirmación antes de continuar.');
                return;
            }

            activarBotonCarga(btnConfirmarEliminar, btnEliminarText, btnEliminarSpinner, 'Eliminando...');

            try {
                const { resp, data } = await llamarApi('eliminar-cuenta', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password, confirmacion: textoConfirmacion }),
                });

                if (!resp.ok || !data.ok) {
                    mostrarAlertaModalEliminar(data.mensaje || 'No se pudo eliminar la cuenta en el servidor.');
                    return;
                }

                limpiarAlmacenamientoLocalObsoleto();

                const modalEl = document.getElementById('modalEliminarCuenta');
                const modalInstance = bootstrap.Modal.getInstance(modalEl);
                if (modalInstance) modalInstance.hide();

                mostrarAlerta(data.mensaje || 'Tu cuenta y datos personales han sido eliminados permanentemente. Redirigiendo...', 'success');
                setTimeout(() => {
                    window.location.replace('../login.html?cuenta_eliminada=1');
                }, 1500);
            } catch {
                mostrarAlertaModalEliminar('Error de conexión con el servidor al intentar eliminar la cuenta.');
            } finally {
                restaurarBotonCarga(btnConfirmarEliminar, btnEliminarText, btnEliminarSpinner, 'Eliminar Permanentemente');
            }
        });
    }

    function mostrarAlertaModalEliminar(mensaje) {
        if (!alertModalEliminar) return;
        alertModalEliminar.innerHTML = `
            <div class="alert alert-danger py-2 px-3 small mb-3" role="alert">
                <i class="bi bi-exclamation-triangle-fill me-1"></i> ${mensaje}
            </div>
        `;
    }

    function mostrarAlerta(mensaje, tipo = 'danger') {
        alertContainer.innerHTML = `
            <div class="alert alert-${tipo} alert-dismissible fade show border-0 d-flex align-items-center gap-2 mb-4" 
                 style="border-radius: 10px; box-shadow: 0 4px 16px rgba(0,0,0,0.25);" role="alert">
                <i class="bi ${tipo === 'success' ? 'bi-check-circle-fill text-success fs-5' : (tipo === 'warning' ? 'bi-exclamation-triangle-fill text-warning fs-5' : 'bi-exclamation-circle-fill text-danger fs-5')}"></i>
                <div class="flex-grow-1">${mensaje}</div>
                <button type="button" class="btn-close shadow-none" data-bs-dismiss="alert" aria-label="Close"></button>
            </div>
        `;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function configurarTogglePassword(btnId, inputId, iconId) {
        const btn = document.getElementById(btnId);
        const input = document.getElementById(inputId);
        const icon = document.getElementById(iconId);

        if (!btn || !input || !icon) return;

        btn.addEventListener('click', () => {
            if (input.type === 'password') {
                input.type = 'text';
                icon.classList.replace('bi-eye-slash', 'bi-eye');
            } else {
                input.type = 'password';
                icon.classList.replace('bi-eye', 'bi-eye-slash');
            }
        });
    }

    function activarBotonCarga(btn, textSpan, spinner, mensajeCarga) {
        btn.disabled = true;
        textSpan.textContent = mensajeCarga;
        spinner.classList.remove('d-none');
    }

    function restaurarBotonCarga(btn, textSpan, spinner, mensajeOriginal) {
        btn.disabled = false;
        textSpan.textContent = mensajeOriginal;
        spinner.classList.add('d-none');
    }
});
