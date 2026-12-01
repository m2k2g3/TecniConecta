// assets/js/cliente/cotizacion-rapida.js

const API_ENDPOINTS = {
  currentUser: '../../backend/controllers/CotizacionController.php?action=usuarioActual',
  technicians: '../../backend/controllers/TecnicoController.php?action=disponibles',
  quoteRequest: '../../backend/controllers/CotizacionController.php?action=crear'
};

let currentUser = null;
let technicians = [];
let selectedTechnician = null;

async function loadCurrentUser() {
  try {
    const response = await fetch(API_ENDPOINTS.currentUser, {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) return;
    const data = await response.json();
    const user = data.usuario || data;
    if (!user || !user.nombre) return;

    currentUser = user;

    // 1. Nombre en la barra superior
    const navUserName = document.querySelector('.user-pill span');
    if (navUserName) navUserName.textContent = user.nombre;

    // 2. Si se usa en el dashboard: iniciales y saludo
    const avatarCircle = document.querySelector('.avatar-circle');
    if (avatarCircle) {
      const iniciales = user.nombre
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(p => p[0].toUpperCase())
        .join('');
      if (avatarCircle.childNodes.length > 0) {
        avatarCircle.childNodes[0].textContent = iniciales;
      }
    }

    const welcomeTitle = document.querySelector('.welcome-banner h1');
    if (welcomeTitle) {
      welcomeTitle.textContent = `¡Hola, ${user.nombre}! 👋`;
    }

    // 3. Dirección por defecto del cliente en el formulario
    const addressInput = document.getElementById('addressInput');
    if (addressInput && user.direccion) {
      addressInput.value = user.direccion;
    }

    // 4. Notificaciones no leídas
    const notifBadge = document.querySelector('.notif-badge');
    if (notifBadge && typeof user.notificaciones_no_leidas !== 'undefined') {
      notifBadge.textContent = user.notificaciones_no_leidas;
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
  if (techTitle) techTitle.textContent = `Solicitar Cotización a ${tech.nombre || ''}`;

  const infoTechName = document.getElementById('infoTechName');
  if (infoTechName) infoTechName.textContent = tech.nombre || '';

  const submitTechName = document.getElementById('submitTechName');
  if (submitTechName) submitTechName.textContent = tech.nombre || '';

  const workshopAddress = document.getElementById('workshopAddress');
  if (workshopAddress && tech.taller) {
    workshopAddress.innerHTML = `<i class="bi bi-building me-1"></i> ${tech.taller}`;
  }

  const techExp = document.getElementById('techExp');
  if (techExp && tech.experiencia) techExp.textContent = tech.experiencia;

  const techRating = document.getElementById('techRating');
  if (techRating && tech.calificacion) techRating.textContent = tech.calificacion;

  const techBaseFee = document.getElementById('techBaseFee');
  if (techBaseFee && tech.tarifa_visita) techBaseFee.textContent = tech.tarifa_visita;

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
      <div class="tech-quick-card d-flex flex-column justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          <img src="${tech.avatar || ''}" alt="${tech.nombre || 'Técnico'}" class="rounded-circle" style="width:52px;height:52px;object-fit:cover;">
          <div>
            <span class="badge-specialty">${tech.especialidad || ''}</span>
            <div class="fw-bold mt-1">${tech.nombre || ''}</div>
            <div class="small text-warning">★ ${tech.calificacion || '0'}/5.0 · <span class="text-muted-custom">${tech.experiencia || ''}</span></div>
          </div>
        </div>
        <div class="d-flex align-items-center justify-content-between pt-2 border-top border-secondary border-opacity-25">
          <div class="small">
            <span class="text-muted-custom">Visita ref:</span>
            <strong class="text-success">${tech.tarifa_visita || '$0 COP'}</strong>
          </div>
          <button type="button" class="btn btn-sm btn-submit-quote" onclick="selectTechFromModal(${tech.id})">
            Seleccionar
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

window.selectTechFromModal = function (id) {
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
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });
    if (!response.ok) throw new Error('Error al consultar técnicos');

    const data = await response.json();
    technicians = Array.isArray(data) ? data : (data.data || []);

    const countEl = document.getElementById('availableCount');
    if (countEl) countEl.textContent = technicians.length;

    if (technicians.length > 0) {
      selectedTechnician = technicians[0];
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
    const form = e.target;

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const payload = {
      id_cliente: currentUser ? currentUser.id : null,
      id_tecnico: selectedTechnician ? selectedTechnician.id : null,
      especialidad: document.getElementById('serviceSelect').value,
      urgencia: document.getElementById('urgencySelect').value,
      modalidad: document.getElementById('modalitySelect').value,
      metodo_pago: document.getElementById('paymentSelect').value,
      descripcion_falla: document.getElementById('damageDescription').value.trim(),
      especificaciones_tecnicas: document.getElementById('techSpecs').value.trim(),
      direccion: document.getElementById('addressInput').value.trim(),
      fecha_hora: document.getElementById('dateInput').value,
      costo_inicial_cop: 0
    };

    try {
      const response = await fetch(API_ENDPOINTS.quoteRequest, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        throw new Error(result.mensaje || 'Error al enviar la cotización');
      }

      window.location.href = 'dashboardCliente.html#solicitudes';
    } catch (error) {
      console.error('Error al guardar la solicitud:', error);
    }
  });
}

// Inicialización al cargar la vista
document.addEventListener('DOMContentLoaded', () => {
  loadCurrentUser();
  loadTechniciansFromDB();
});