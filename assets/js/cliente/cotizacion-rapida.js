// assets/js/cliente/cotizacion-rapida.js

const API_ENDPOINTS = {
  session: '../../backend/controllers/AuthController.php?accion=sesion',
  currentUser: '../../backend/controllers/CotizacionController.php?action=usuarioActual',
  technicians: '../../backend/controllers/TecnicoController.php?action=disponibles',
  quoteRequest: '../../backend/controllers/CotizacionController.php?action=crear'
};

let currentUser = null;
let esTecnicoLogueado = false;
let technicians = [];
let selectedTechnician = null;

function escaparHtml(valor) {
  const div = document.createElement('div');
  div.textContent = valor ?? '';
  return div.innerHTML;
}

function crearInsigniaColegaHTML() {
  return `
    <span class="badge-colega" title="Técnico acreditado: las cotizaciones entre colegas están deshabilitadas">
      <i class="bi bi-patch-check-fill"></i> Colega
    </span>
  `;
}

function mostrarAlertaCotizacion(mensaje, tipo = 'danger') {
  const container = document.getElementById('colegaAlertContainer');
  if (!container) return;
  container.innerHTML = `
    <div class="alert alert-${tipo} alert-dismissible fade show border-0 d-flex align-items-center gap-2 mb-4" role="alert">
      <i class="bi ${tipo === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} fs-5"></i>
      <div class="flex-grow-1">${mensaje}</div>
      <button type="button" class="btn-close shadow-none" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function aplicarModoColegaEnCotizacion() {
  if (!esTecnicoLogueado) return;

  // 1. Cambiar insignia de sesión en la barra superior
  const roleBadge = document.querySelector('.client-badge');
  if (roleBadge) {
    roleBadge.className = 'badge-colega';
    roleBadge.innerHTML = '<i class="bi bi-patch-check-fill"></i> Colega Acreditado';
  }

  // 2. Ocultar botones de "Cotizar" / selector de técnico y el formulario de cotización
  const elementosOcultar = [
    document.getElementById('btnSubmitQuote'),
    document.getElementById('btnOpenQuickModal'),
    document.getElementById('quoteForm'),
    ...document.querySelectorAll('.btn-other-techs, .btn-search-addon, .info-banner')
  ];
  elementosOcultar.forEach(el => {
    if (el) el.classList.add('d-none');
  });

  // 3. Ocultar y bloquear el modal de vista rápida/cotización
  const modalEl = document.getElementById('quickViewModal');
  if (modalEl) {
    const instance = window.bootstrap ? bootstrap.Modal.getInstance(modalEl) : null;
    if (instance) instance.hide();
    modalEl.classList.add('d-none');
    modalEl.addEventListener('show.bs.modal', (ev) => ev.preventDefault());
  }

  // 4. Mostrar insignia de Colega en la cabecera del técnico y aviso informativo
  const techTitle = document.getElementById('techTitle');
  if (techTitle && !techTitle.querySelector('.badge-colega')) {
    const nombreTecnico = selectedTechnician ? selectedTechnician.nombre : 'Profesional';
    techTitle.innerHTML = `${nombreTecnico} <span class="ms-2">${crearInsigniaColegaHTML()}</span>`;
  }

  const container = document.getElementById('colegaAlertContainer');
  if (container) {
    container.innerHTML = `
      <div class="colega-banner mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          ${crearInsigniaColegaHTML()}
          <div>
            <div class="fw-bold text-white mb-1">Acceso de Colega Técnico Acreditado</div>
            <p class="mb-0 small text-muted-custom">
              El sistema detectó que iniciaste sesión como <strong>Técnico</strong>. Los botones, modales y envío de solicitudes de cotización están deshabilitados para evitar contrataciones erróneas entre colegas.
            </p>
          </div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <a href="dashboardCliente.html" class="btn btn-sm btn-outline-light rounded-pill px-3">
            <i class="bi bi-grid-fill me-1"></i> Ver Catálogo
          </a>
          <a href="../tecnico/dashboard.html" class="btn btn-sm btn-outline-info rounded-pill px-3">
            <i class="bi bi-tools me-1"></i> Mi Panel de Técnico
          </a>
        </div>
      </div>
    `;
  }
}

async function loadCurrentUser() {
  try {
    let user = null;

    const response = await fetch(API_ENDPOINTS.currentUser, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });

    if (response.ok) {
      const data = await response.json();
      user = data.usuario || null;
    }

    if (!user) {
      const sesRes = await fetch(API_ENDPOINTS.session, {
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (sesRes.ok) {
        const sesData = await sesRes.json();
        if (sesData.ok && sesData.usuario) {
          user = sesData.usuario;
        }
      }
    }

    if (!user || !user.nombre) return;

    currentUser = user;
    esTecnicoLogueado = Boolean(user.es_tecnico) || (user.rol || '').toLowerCase() === 'tecnico';

    const navUserName = document.querySelector('.user-pill span');
    if (navUserName) navUserName.textContent = user.nombre;

    const addressInput = document.getElementById('addressInput');
    if (addressInput && user.direccion) {
      addressInput.value = user.direccion;
    }

    const notifBadge = document.querySelector('.notif-badge');
    if (notifBadge && typeof user.notificaciones_no_leidas !== 'undefined') {
      notifBadge.textContent = user.notificaciones_no_leidas;
    }

    if (esTecnicoLogueado) {
      aplicarModoColegaEnCotizacion();
    }
  } catch (error) {
    console.error('No se pudo cargar la sesión del usuario:', error);
  }
}

function renderTechnicianHeader(tech) {
  if (!tech) return;

  const avatarEl = document.getElementById('techAvatar');
  if (avatarEl) {
    if (tech.avatar) avatarEl.src = tech.avatar;
    avatarEl.alt = tech.nombre || 'Técnico';
  }

  const specialtyBadge = document.getElementById('techSpecialtyBadge');
  if (specialtyBadge) specialtyBadge.textContent = tech.especialidad || '';

  const techTitle = document.getElementById('techTitle');
  if (techTitle) {
    techTitle.innerHTML = esTecnicoLogueado
      ? `${tech.nombre || 'Técnico'} <span class="ms-2">${crearInsigniaColegaHTML()}</span>`
      : `Solicitar Cotización a ${tech.nombre || ''}`;
  }

  const infoTechName = document.getElementById('infoTechName');
  if (infoTechName) infoTechName.textContent = tech.nombre || '';

  const submitTechName = document.getElementById('submitTechName');
  if (submitTechName) submitTechName.textContent = tech.nombre || '';

  const workshopAddress = document.getElementById('workshopAddress');
  if (workshopAddress && tech.taller) {
    workshopAddress.innerHTML = `<i class="bi bi-building me-1"></i> ${escaparHtml(tech.taller)}`;
  }

  const techExp = document.getElementById('techExp');
  if (techExp && tech.experiencia) techExp.textContent = tech.experiencia;

  const techRating = document.getElementById('techRating');
  if (techRating && tech.calificacion) techRating.textContent = tech.calificacion;

  const techBaseFee = document.getElementById('techBaseFee');
  if (techBaseFee && tech.tarifa_visita) techBaseFee.textContent = tech.tarifa_visita;

  const techHourlyRange = document.getElementById('techHourlyRange');
  if (techHourlyRange) techHourlyRange.textContent = tech.tarifa_hora_rango || 'Por acordar';

  const techBillingNotes = document.getElementById('techBillingNotes');
  if (techBillingNotes) {
    techBillingNotes.textContent = tech.notas_cobro || 'Sin condiciones adicionales registradas.';
  }

  const serviceSelect = document.getElementById('serviceSelect');
  if (serviceSelect && tech.especialidad) serviceSelect.value = tech.especialidad;
}

function renderQuickModalList(filterSpecialty = '') {
  const container = document.getElementById('techniciansQuickList');
  if (!container) return;

  const filtered = filterSpecialty
    ? technicians.filter(t => (t.especialidad || '').toLowerCase() === filterSpecialty.toLowerCase())
    : technicians;

  if (!filtered.length) {
    container.innerHTML = `
      <div class="col-12 text-center text-muted-custom py-3">
        No hay técnicos disponibles para esta especialidad.
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(tech => `
    <div class="col-md-6">
      <div class="tech-quick-card d-flex flex-column justify-content-between gap-2 h-100">
        <div>
          <div class="d-flex align-items-center gap-3 mb-2">
            <img src="${escaparHtml(tech.avatar || '')}" alt="${escaparHtml(tech.nombre || 'Técnico')}" class="rounded-circle" style="width:52px;height:52px;object-fit:cover;">
            <div>
              <span class="badge-specialty">${escaparHtml(tech.especialidad || '')}</span>
              <div class="fw-bold mt-1">${escaparHtml(tech.nombre || '')}</div>
              <div class="small text-warning">★ ${escaparHtml(tech.calificacion || '0')}/5.0 · <span class="text-muted-custom">${escaparHtml(tech.experiencia || '')}</span></div>
            </div>
          </div>
          <div class="small text-muted-custom mb-1"><i class="bi bi-building text-info me-1"></i>${escaparHtml(tech.taller || 'Atención a domicilio')}</div>
          <div class="small text-muted-custom mb-1"><i class="bi bi-clock text-info me-1"></i>Hora: <strong class="text-white">${escaparHtml(tech.tarifa_hora_rango || 'Por acordar')}</strong></div>
          ${tech.notas_cobro ? `<div class="small text-light opacity-75"><i class="bi bi-file-earmark-text text-warning me-1"></i>${escaparHtml(tech.notas_cobro)}</div>` : ''}
        </div>
        <div class="d-flex align-items-center justify-content-between pt-2 border-top border-secondary border-opacity-25">
          <div class="small">
            <span class="text-muted-custom">Visita base:</span>
            <strong class="text-success">${escaparHtml(tech.tarifa_visita || '$0 COP')}</strong>
          </div>
          ${esTecnicoLogueado
            ? crearInsigniaColegaHTML()
            : `<button type="button" class="btn btn-sm btn-submit-quote" onclick="selectTechFromModal(${Number(tech.id)})">Seleccionar</button>`}
        </div>
      </div>
    </div>
  `).join('');
}

window.selectTechFromModal = function (id) {
  if (esTecnicoLogueado) return;

  const found = technicians.find(t => Number(t.id) === Number(id));
  if (!found) return;

  selectedTechnician = found;
  renderTechnicianHeader(selectedTechnician);

  const modalEl = document.getElementById('quickViewModal');
  const modalInstance = modalEl ? bootstrap.Modal.getInstance(modalEl) : null;
  if (modalInstance) modalInstance.hide();
};

async function loadTechniciansFromDB() {
  try {
    const response = await fetch(API_ENDPOINTS.technicians, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });
    if (!response.ok) throw new Error('Error al consultar técnicos');

    const data = await response.json();
    technicians = Array.isArray(data) ? data : (data.data || []);

    const countEl = document.getElementById('availableCount');
    if (countEl) countEl.textContent = technicians.length;

    if (technicians.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const paramId = Number(params.get('tecnico') || 0);
      selectedTechnician = technicians.find(t => Number(t.id) === paramId) || technicians[0];
      renderTechnicianHeader(selectedTechnician);
      renderQuickModalList(selectedTechnician.especialidad);
    } else {
      renderQuickModalList();
    }
  } catch (error) {
    console.error('No se pudieron cargar los técnicos desde la BD:', error);
  }
}

const serviceSelectEl = document.getElementById('serviceSelect');
if (serviceSelectEl) {
  serviceSelectEl.addEventListener('change', (e) => {
    renderQuickModalList(e.target.value);
  });
}

const quoteFormEl = document.getElementById('quoteForm');
if (quoteFormEl) {
  quoteFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (esTecnicoLogueado) {
      mostrarAlertaCotizacion('No puedes enviar solicitudes de cotización a otros técnicos con una cuenta de Técnico.', 'warning');
      return;
    }

    const form = e.target;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const payload = {
      id_tecnico: selectedTechnician ? selectedTechnician.id : null,
      especialidad: document.getElementById('serviceSelect').value,
      urgencia: document.getElementById('urgencySelect').value,
      modalidad: document.getElementById('modalitySelect').value,
      metodo_pago: document.getElementById('paymentSelect').value,
      descripcion_falla: document.getElementById('damageDescription').value.trim(),
      especificaciones_tecnicas: document.getElementById('techSpecs').value.trim(),
      direccion: document.getElementById('addressInput').value.trim(),
      fecha_hora: document.getElementById('dateInput').value
    };

    try {
      const response = await fetch(API_ENDPOINTS.quoteRequest, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        mostrarAlertaCotizacion(result.mensaje || 'Error al enviar la cotización.', 'danger');
        return;
      }

      window.location.href = 'dashboardCliente.html#solicitudes';
    } catch (error) {
      console.error('Error al guardar la solicitud:', error);
      mostrarAlertaCotizacion('No se pudo conectar con el servidor. Verifica que Laragon esté encendido.', 'danger');
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadCurrentUser();
  await loadTechniciansFromDB();
});
