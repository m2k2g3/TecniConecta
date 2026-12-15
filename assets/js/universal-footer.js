(function () {
  const route = window.location.pathname.toLowerCase();
  let text;

  if (route.includes('/admin/')) {
    text = '© 2026 <strong>TecniConecta</strong> · Panel Administrativo de Supervisión y Métricas Globales.';
  } else if (route.includes('/tecnico/')) {
    text = '© 2026 <strong>TecniConecta</strong> · Red Oficial de Servicios Técnicos Profesionales en Duitama.';
  } else {
    text = '© 2026 <strong>TecniConecta</strong> · Plataforma de Servicios Técnicos Profesionales en Duitama.';
  }

  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('../css/universal-footer.css', document.currentScript.src).href;
  document.head.appendChild(style);

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('footer:not(.universal-footer-tc)').forEach((footer) => footer.remove());

    let footer = document.querySelector('footer.universal-footer-tc');
    if (!footer) {
      footer = document.createElement('footer');
      footer.className = 'universal-footer-tc';
      document.body.appendChild(footer);
    }
    footer.innerHTML = text;
  });
})();
