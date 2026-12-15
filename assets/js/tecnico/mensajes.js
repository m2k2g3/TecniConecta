const API_MENSAJES = '../../backend/controllers/MensajesTecnicoController.php';

let conversacionesCache = [];
let solicitudActivaId = null;
let refrescandoConversaciones = false;

function escaparHTML(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}

function mostrarAlertaMensajes(mensaje, tipo = 'success') {
    const contenedor = document.getElementById('feedbackMensajesContainer');
    if (!contenedor) {
        alert(mensaje);
        return;
    }

    const clase = tipo === 'success'
        ? 'alert-success border-success text-success bg-success bg-opacity-10'
        : 'alert-danger border-danger text-danger bg-danger bg-opacity-10';

    contenedor.innerHTML = `
        <div class="alert ${clase} d-flex align-items-center justify-content-between p-3 rounded-3 mb-4" role="alert">
            <span class="small fw-semibold">${escaparHTML(mensaje)}</span>
            <button type="button" class="btn-close btn-close-white" onclick="this.parentElement.remove()" aria-label="Cerrar"></button>
        </div>
    `;
}

async function cargarBarraNavegacionMensajes() {
    const navContainer = document.getElementById('technicianNavContainer');
    if (!navContainer) return;

    try {
        const res = await fetch('_TechnicianNav.html', { credentials: 'same-origin' });
        if (res.ok) {
            navContainer.innerHTML = await res.text();
            navContainer.querySelector('[data-nav="mensajes"]')?.classList.add('active');
        }
    } catch (err) {
        console.error('Error cargando _TechnicianNav.html:', err);
    }
}

async function cargarConversaciones() {
    const listaEl = document.getElementById('listaConversaciones');
    if (!listaEl || refrescandoConversaciones) return;
    refrescandoConversaciones = true;

    try {
        const res = await fetch(API_MENSAJES, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || 'No se pudieron cargar las conversaciones.');
        }

        const navNombreEl = document.getElementById('navUsuarioNombre');
        if (navNombreEl && data.nombreUsuario) {
            navNombreEl.textContent = data.nombreUsuario;
        }

        conversacionesCache = data.conversaciones || [];
        renderizarConversaciones();

        if (conversacionesCache.length > 0) {
            const idObjetivo = solicitudActivaId && conversacionesCache.some(c => Number(c.SolicitudId) === Number(solicitudActivaId))
                ? Number(solicitudActivaId)
                : Number(conversacionesCache[0].SolicitudId);
            await seleccionarConversacion(idObjetivo);
        } else {
            solicitudActivaId = null;
            document.getElementById('tituloChatActivo').textContent = 'Sin conversaciones activas';
            document.getElementById('subtituloChatActivo').textContent = '';
            document.getElementById('historialMensajes').innerHTML = `
                <p class="text-secondary small text-center my-auto py-4">Aún no tienes solicitudes o mensajes con clientes.</p>
            `;
            document.getElementById('inputMensajeTexto').disabled = true;
            document.getElementById('btnEnviarMensaje').disabled = true;
        }
    } catch (err) {
        listaEl.innerHTML = `<div class="alert alert-danger small mb-0">${escaparHTML(err.message)}</div>`;
    } finally {
        refrescandoConversaciones = false;
    }
}

function renderizarConversaciones() {
    const listaEl = document.getElementById('listaConversaciones');
    if (!listaEl) return;

    const normalizarTexto = texto => String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es');
    const buscador = document.getElementById('buscadorConversaciones');
    const termino = normalizarTexto(buscador?.value).trim();
    const conversacionesVisibles = conversacionesCache.filter(conv =>
        normalizarTexto(conv.NombreCliente).includes(termino)
    );

    if (!conversacionesVisibles.length) {
        const mensaje = conversacionesCache.length
            ? 'No se encontraron clientes con ese nombre.'
            : 'No tienes solicitudes activas ni chats con clientes.';
        listaEl.innerHTML = `<p class="text-secondary small mb-0">${mensaje}</p>`;
        return;
    }

    listaEl.innerHTML = conversacionesVisibles.map(conv => {
        const activa = Number(conv.SolicitudId) === Number(solicitudActivaId) ? 'activa' : '';
        return `
            <div class="conversacion-item p-3 ${activa}" data-solicitud-id="${Number(conv.SolicitudId)}">
                <div class="d-flex justify-content-between align-items-start gap-2">
                    <div>
                        <strong class="text-white small d-block">${escaparHTML(conv.NombreCliente)}</strong>
                        <span class="text-secondary small d-block">${escaparHTML(conv.DescripcionProblema)}</span>
                    </div>
                    <div class="d-flex align-items-center gap-1">
                        ${Number(conv.MensajesNoLeidos) > 0
                            ? `<span class="badge rounded-pill bg-danger" aria-label="${Number(conv.MensajesNoLeidos)} mensajes no leídos">${Number(conv.MensajesNoLeidos)}</span>`
                            : ''}
                        <span class="badge bg-info bg-opacity-25 text-info">#${Number(conv.SolicitudId)}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    listaEl.querySelectorAll('.conversacion-item').forEach(item => {
        item.addEventListener('click', () => {
            seleccionarConversacion(Number(item.dataset.solicitudId));
        });
    });
}

async function seleccionarConversacion(solicitudId) {
    solicitudActivaId = Number(solicitudId);
    renderizarConversaciones();

    const conv = conversacionesCache.find(c => Number(c.SolicitudId) === solicitudActivaId);
    const tituloEl = document.getElementById('tituloChatActivo');
    const subtituloEl = document.getElementById('subtituloChatActivo');
    const historialEl = document.getElementById('historialMensajes');
    const inputEl = document.getElementById('inputMensajeTexto');
    const btnEl = document.getElementById('btnEnviarMensaje');

    if (tituloEl && conv) {
        tituloEl.textContent = `Chat con ${conv.NombreCliente} (Orden #${conv.SolicitudId})`;
    }
    if (subtituloEl && conv) {
        subtituloEl.textContent = conv.DescripcionProblema || '';
    }

    inputEl.disabled = false;
    btnEl.disabled = false;

    try {
        const res = await fetch(`${API_MENSAJES}?solicitud_id=${encodeURIComponent(solicitudActivaId)}`, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);

        const mensajes = data.mensajes || [];
        if (conv) {
            conv.MensajesNoLeidos = 0;
            renderizarConversaciones();
        }
        if (!mensajes.length) {
            historialEl.innerHTML = `
                <p class="text-secondary small text-center my-auto py-4">Aún no hay mensajes en esta orden. Escribe el primero abajo.</p>
            `;
            return;
        }

        historialEl.innerHTML = mensajes.map(msg => {
            const esTecnico = String(msg.RemitenteRol).toLowerCase() === 'tecnico';
            const claseAlineacion = esTecnico ? 'align-self-end burbuja-tecnico' : 'align-self-start burbuja-cliente';
            return `
                <div class="p-3 ${claseAlineacion}">
                    <div class="small">${escaparHTML(msg.Contenido)}</div>
                    <div class="text-end mt-1" style="font-size: 10px; opacity: 0.75;">${escaparHTML(msg.FechaEnvio || '')}</div>
                </div>
            `;
        }).join('');

        historialEl.scrollTop = historialEl.scrollHeight;
    } catch (err) {
        historialEl.innerHTML = `<div class="alert alert-danger small mb-0">${escaparHTML(err.message)}</div>`;
    }
}

function configurarEnvioMensaje() {
    const form = document.getElementById('formEnviarMensaje');
    const input = document.getElementById('inputMensajeTexto');
    const btn = document.getElementById('btnEnviarMensaje');
    if (!form || !input) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!solicitudActivaId) return;

        const contenido = input.value.trim();
        if (!contenido) return;

        try {
            btn.disabled = true;
            const res = await fetch(API_MENSAJES, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    solicitud_id: solicitudActivaId,
                    contenido
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.message);

            input.value = '';
            await cargarConversaciones();
        } catch (err) {
            mostrarAlertaMensajes(err.message, 'error');
        } finally {
            btn.disabled = false;
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarBarraNavegacionMensajes();
    configurarEnvioMensaje();
    document.getElementById('buscadorConversaciones')?.addEventListener('input', renderizarConversaciones);
    await cargarConversaciones();
    window.setInterval(() => {
        if (document.visibilityState === 'visible') cargarConversaciones();
    }, 15000);
});