(() => {
  const script  = document.currentScript;
  const roles   = script?.dataset?.rol ? script.dataset.rol.split(',').map((r) => r.trim().toLowerCase()) : [];
  const api     = new URL('../../../backend/controllers/AuthController.php', script ? script.src : window.location.href).href;
  const raiz    = new URL('../../../', script ? script.src : window.location.href).href;
  const login   = raiz + 'vistas/login.html';
  let csrfToken = '';

  document.documentElement.style.visibility = 'hidden'; // Evita parpadeo antes de validar rol
  [
    ['Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'],
    ['Pragma', 'no-cache'],
  ].forEach(([name, content]) => {
    if (!document.querySelector(`meta[http-equiv="${name}"]`)) {
      const meta = document.createElement('meta');
      meta.httpEquiv = name;
      meta.content = content;
      document.head.appendChild(meta);
    }
  });

  const limpiarAlmacenamientoTemporal = () => {
    ['db_clientes_tecni', 'usuario_activo'].forEach((key) => {
      try { localStorage.removeItem(key); } catch {}
      try { sessionStorage.removeItem(key); } catch {}
    });
  };

  const validarSesion = async () => {
    try {
      const d = await (await fetch(`${api}?accion=sesion`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })).json();
      if (!d.ok) {
        limpiarAlmacenamientoTemporal();
        location.replace(login);
        return;
      }
      if (roles.length > 0 && !roles.includes((d.usuario.rol || '').toLowerCase())) {
        location.replace(raiz + d.redirect);
        return;
      }
    window.usuarioActual = d.usuario;
csrfToken = d.csrf_token || '';
// Avisa a otros scripts (p. ej. admin-layout.js) que ya se conoce al usuario
document.dispatchEvent(new CustomEvent('usuario:listo', { detail: d.usuario }));
document.documentElement.style.visibility = '';
    } catch {
      limpiarAlmacenamientoTemporal();
      location.replace(login);
    }
  };

  validarSesion();
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) validarSesion();
  });

  let cerrandoSesion = false;
  window.cerrarSesion = async () => {
    if (cerrandoSesion) return;
    cerrandoSesion = true;

    try {
      const sesionRespuesta = await fetch(`${api}?accion=sesion`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const sesion = await sesionRespuesta.json();
      if (!sesionRespuesta.ok) {
        throw new Error(sesion.mensaje || 'No se pudo validar la sesión.');
      }
      if (!sesion.ok) {
        limpiarAlmacenamientoTemporal();
        location.replace(login);
        return;
      }

      csrfToken = sesion.csrf_token || '';
      if (!csrfToken) {
        throw new Error('No se pudo validar la solicitud de cierre de sesión.');
      }

      const respuesta = await fetch(`${api}?accion=logout`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'X-CSRF-Token': csrfToken },
      });
      const datos = await respuesta.json();
      if (!respuesta.ok || datos.ok !== true) {
        throw new Error(datos.mensaje || 'No se pudo cerrar la sesión.');
      }

      limpiarAlmacenamientoTemporal();
      location.replace(`${login}?logout=1`);
    } catch (e) {
      console.error('Error al cerrar sesión:', e);
      cerrandoSesion = false;
      alert(e.message || 'No se pudo cerrar la sesión. Inténtalo de nuevo.');
    }
  };
})();