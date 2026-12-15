(function () {
  function normalizarNavegacionCliente() {
    const path = window.location.pathname.toLowerCase();
    const topNav = document.querySelector('nav.navbar-top');
    if (topNav) {
      topNav.className = 'navbar-top d-flex align-items-center justify-content-between';
      topNav.innerHTML = `
        <div class="d-flex align-items-center gap-4">
          <a href="dashboardCliente.html" class="brand-logo">
            <i class="bi bi-cpu-fill brand-icon-glow"></i>
            <div>Tecni<span>Conecta</span></div>
          </a>
          <div class="d-none d-md-flex align-items-center gap-2">
            <a href="dashboardCliente.html" class="nav-top-link"><i class="bi bi-house-door me-1"></i> Inicio</a>
            <a href="dashboardCliente.html#seccionTecnicosAprobados" class="nav-top-link"><i class="bi bi-tools me-1"></i> Catálogo de Técnicos</a>
            <a href="dashboardCliente.html" class="nav-top-link active"><i class="bi bi-speedometer2 me-1"></i> Mi Panel</a>
          </div>
        </div>
        <div class="d-flex align-items-center gap-3">
          <a href="notificaciones.html" class="notif-btn" title="Notificaciones" style="text-decoration:none;">
            <i class="bi bi-bell-fill"></i>
            <span class="notif-badge" id="topbarNotifBadge">0</span>
          </a>
          <div class="dropdown">
            <div class="user-pill dropdown-toggle" data-bs-toggle="dropdown">
              <i class="bi bi-person-circle text-info"></i>
              <span id="navUserName">Cliente</span>
            </div>
            <ul class="dropdown-menu dropdown-menu-end bg-dark border-secondary">
              <li><a class="dropdown-item text-light" href="profile-client.html">Mi Perfil</a></li>
              <li><hr class="dropdown-divider border-secondary"></li>
              <li><button type="button" class="dropdown-item text-danger" id="btnLogoutMenu">Cerrar Sesión</button></li>
            </ul>
          </div>
        </div>`;

      topNav.querySelector('#btnLogoutMenu')?.addEventListener('click', () => {
        if (typeof window.cerrarSesion === 'function') window.cerrarSesion();
      });
    }

    const subnav = document.querySelector('.subnav-container');
    if (subnav) {
      subnav.innerHTML = `
        <div class="subnav-tabs">
          <a href="dashboardCliente.html" class="subnav-pill${path.includes('dashboardcliente') ? ' active' : ''}"><i class="bi bi-speedometer2"></i> Panel Principal</a>
          <a href="mis-solicitudes.html" class="subnav-pill${path.includes('mis-solicitudes') ? ' active' : ''}"><i class="bi bi-journal-text"></i> Mis Solicitudes</a>
          <a href="cotizacion-rapida.html" class="subnav-pill${path.includes('cotizacion-rapida') ? ' active' : ''}"><i class="bi bi-wrench-adjustable"></i> Solicitar Servicio</a>
          <a href="notificaciones.html" class="subnav-pill${path.includes('notificaciones') ? ' active' : ''}"><i class="bi bi-bell"></i> Notificaciones <span class="pill-counter" id="subnavNotifCount">0</span></a>
          <a href="profile-client.html" class="subnav-pill${path.includes('profile-client') ? ' active' : ''}"><i class="bi bi-person"></i> Mi Perfil</a>
        </div>
        <div class="client-badge">
          <i class="bi bi-shield-check me-1"></i> Sesión de Cliente
        </div>`;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', normalizarNavegacionCliente);
  } else {
    normalizarNavegacionCliente();
  }
})();
