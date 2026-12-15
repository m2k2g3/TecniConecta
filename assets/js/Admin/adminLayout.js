(() => {
  const HEADER_HTML = `
  <nav class="navbar-top d-flex align-items-center justify-content-between">
    <div class="d-flex align-items-center gap-3">
      <a href="dashboard.html" class="brand-logo">
        <i class="bi bi-cpu-fill brand-icon-glow"></i>
        <div>Tecni<span>Conecta</span></div>
      </a>
      <span class="badge bg-danger bg-opacity-25 text-danger border border-danger border-opacity-50 px-3 py-1 rounded-pill d-none d-sm-inline-flex align-items-center gap-1">
        <i class="bi bi-shield-lock"></i> Administración
      </span>
    </div>

    <div class="d-flex align-items-center gap-3">
      <div class="dropdown">
        <button class="user-pill dropdown-toggle border-0" type="button" data-bs-toggle="dropdown" aria-expanded="false">
          <i class="bi bi-person-circle text-info"></i>
          <span id="adminNombreNav">Administrador</span>
        </button>
        <ul class="dropdown-menu dropdown-menu-end bg-dark border-secondary">
          <li><a class="dropdown-item text-light" href="Validaciones.html">Validar Técnicos</a></li>
          <li><a class="dropdown-item text-light" href="reportes.html">Reportes Analíticos</a></li>
          <li><hr class="dropdown-divider border-secondary"></li>
          <li><button type="button" class="dropdown-item text-danger" data-accion="logout">Cerrar Sesión</button></li>
        </ul>
      </div>
      <button type="button" class="btn btn-outline-danger btn-sm rounded-3" data-accion="logout" title="Cerrar sesión">
        <i class="bi bi-box-arrow-right me-1"></i> Salir
      </button>
    </div>
  </nav>`;

  const pintarNombre = (usuario) => {
    const el = document.getElementById('adminNombreNav');
    if (el && usuario && usuario.nombre) el.textContent = usuario.nombre;
  };

  const montarHeader = () => {
    const cont = document.getElementById('adminHeader');
    if (!cont) return;
    cont.innerHTML = HEADER_HTML;
    pintarNombre(window.usuarioActual);
  };

  const montarNav = async () => {
    const cont = document.getElementById('adminNavContainer');
    if (!cont) return;

    try {
      const res = await fetch('_AdminNav.html', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cont.innerHTML = await res.text();
    } catch (e) {
      console.error('No se pudo cargar _AdminNav.html:', e);
      return;
    }

    // Pestaña activa según el nombre del archivo actual (dashboard, validaciones, clientes...)
    const actual = (location.pathname.split('/').pop() || 'dashboard.html')
      .replace(/\.html$/i, '')
      .toLowerCase();

    cont.querySelectorAll('.subnav-pill').forEach((a) => {
      const activa = (a.dataset.nav || '').toLowerCase() === actual;
      a.classList.toggle('active', activa);
      if (activa) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    document.dispatchEvent(new CustomEvent('adminnav:listo'));
  };

  // Cerrar sesión (delegado: funciona aunque el header se inyecte después)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-accion="logout"]');
    if (!btn) return;
    e.preventDefault();
    if (typeof window.cerrarSesion === 'function') window.cerrarSesion();
    else location.replace('../login.html');
  });

  // guard.js avisa cuando ya conoce al usuario
  document.addEventListener('usuario:listo', (e) => pintarNombre(e.detail));

  const iniciar = () => { montarHeader(); montarNav(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();