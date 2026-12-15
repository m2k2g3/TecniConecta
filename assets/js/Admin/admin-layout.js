(() => {
  async function montarNavegacionAdmin() {
    const navContainer = document.getElementById('adminNavContainer');
    if (!navContainer) return;

    try {
      const response = await fetch('_AdminNav.html?v=20261215', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('No se pudo cargar la navegacion administrativa.');

      navContainer.innerHTML = await response.text();
      const fileName = (window.location.pathname.split('/').pop() || '').toLowerCase();
      const paginasPorArchivo = {
        'validaciones.html': 'validaciones',
        'tecnicos.html': 'tecnicos',
        'solicitudes.html': 'solicitudes',
        'clientes.html': 'clientes',
        'reportes.html': 'reportes',
        'dashboard.html': 'dashboard',
      };
      const paginaActual = paginasPorArchivo[fileName] || 'dashboard';
      navContainer.querySelectorAll('.subnav-pill.active').forEach((link) => {
        link.classList.remove('active');
      });
      const activeLink = navContainer.querySelector(`[data-nav="${paginaActual}"]`);
      activeLink?.classList.add('active');
    } catch (error) {
      console.error(error);
      navContainer.innerHTML = `
        <nav class="subnav-container" aria-label="Navegacion administrativa">
          <div class="subnav-tabs">
            <a href="dashboard.html" class="subnav-pill" data-nav="dashboard">Resumen</a>
            <a href="Validaciones.html" class="subnav-pill" data-nav="validaciones">Validaciones</a>
            <a href="tecnicos.html" class="subnav-pill" data-nav="tecnicos">Tecnicos</a>
            <a href="solicitudes.html" class="subnav-pill" data-nav="solicitudes">Solicitudes</a>
            <a href="Clientes.html" class="subnav-pill" data-nav="clientes">Clientes</a>
            <a href="reportes.html" class="subnav-pill" data-nav="reportes">Reportes</a>
          </div>
          <div class="admin-mode-badge">Modo Administrador</div>
        </nav>`;
    }
  }

  function montarEncabezadoAdmin() {
    const header = document.getElementById('adminHeader');
    if (!header) return;

    header.innerHTML = `
      <nav class="navbar-top d-flex align-items-center justify-content-between">
        <a href="dashboard.html" class="brand-logo">
          <i class="bi bi-cpu-fill brand-icon-glow"></i>
          <div>Tecni<span>Conecta</span></div>
        </a>
        <button type="button" class="btn btn-outline-danger btn-sm" onclick="window.cerrarSesion()">
          <i class="bi bi-box-arrow-right me-1"></i>Salir
        </button>
      </nav>`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    montarEncabezadoAdmin();
    montarNavegacionAdmin();
  });
})();
