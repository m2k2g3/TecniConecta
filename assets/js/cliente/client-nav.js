(() => {
  const navContainer = document.getElementById('clientNavContainer');
  if (!navContainer) {
    throw new Error('No se encontró el contenedor de navegación del cliente.');
  }

  const fileName = (window.location.pathname.split('/').pop() || '').toLowerCase();
  const pagesByFile = {
    'dashboardcliente.html': 'panel',
    'mis-solicitudes.html': 'solicitudes',
    'cotizacion-rapida.html': 'solicitar',
    'notificaciones.html': 'notificaciones',
    'profile-client.html': 'perfil'
  };
  const currentPage = pagesByFile[fileName] || '';

  const links = [
    ['panel', 'dashboardCliente.html', 'bi-speedometer2', 'Panel Principal'],
    ['solicitudes', 'mis-solicitudes.html', 'bi-journal-text', 'Mis Solicitudes'],
    ['solicitar', 'cotizacion-rapida.html', 'bi-wrench-adjustable', 'Solicitar Servicio'],
    ['notificaciones', 'notificaciones.html', 'bi-bell', 'Notificaciones'],
    ['mensajes', 'dashboardCliente.html#seccionChatCliente', 'bi-chat-dots', 'Mensajes'],
    ['perfil', 'profile-client.html', 'bi-person', 'Mi Perfil']
  ];

  const linksMarkup = links.map(([key, href, icon, label]) => {
    const active = key === currentPage;
    const notificationCount = key === 'notificaciones'
      ? ' <span class="pill-counter" id="subnavNotifCount" aria-label="Notificaciones sin leer">0</span>'
      : '';
    return `<a href="${href}" class="subnav-pill${active ? ' active' : ''}" data-nav="${key}"${active ? ' aria-current="page"' : ''}><i class="bi ${icon}"></i> ${label}${notificationCount}</a>`;
  }).join('');

  navContainer.innerHTML = `
    <nav class="subnav-container" aria-label="Navegación de cliente">
      <div class="subnav-tabs">${linksMarkup}</div>
      <div class="client-badge">
        <i class="bi bi-shield-check me-1"></i> Sesión de Cliente
      </div>
    </nav>`;
})();
