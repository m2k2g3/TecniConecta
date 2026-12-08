// assets/js/Admin/dashboard.js
const API_ADMIN_DASHBOARD = '../../backend/controllers/AdminDashboardController.php?action=resumen';

let chartCategoriasInstance = null;
let chartMensualesInstance = null;
let autoRefreshTimer = null;

function escaparHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto ?? '';
  return div.innerHTML;
}

function formatearCop(valor) {
  const num = Number(valor || 0);
  if (!Number.isFinite(num)) return '$0 COP';
  return `$${num.toLocaleString('es-CO')} COP`;
}

function mostrarErrorDashboard(mensaje) {
  const cont = document.getElementById('adminErrorContainer');
  if (!cont) return;
  if (!mensaje) {
    cont.innerHTML = '';
    return;
  }
  cont.innerHTML = `
    <div class="alert alert-danger d-flex align-items-center justify-content-between mb-4" role="alert">
      <div><i class="bi bi-exclamation-triangle-fill me-2"></i>${escaparHtml(mensaje)}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;
}

async function cargarBarraNavegacionAdmin(navActiva = 'dashboard') {
  const cont = document.getElementById('adminNavContainer');
  if (!cont) return;

  try {
    const res = await fetch('_AdminNav.html', {
      credentials: 'same-origin',
      cache: 'no-store'
    });
    if (res.ok) {
      cont.innerHTML = await res.text();
      const link = cont.querySelector(`[data-nav="${navActiva}"]`);
      if (link) link.classList.add('active');
    }
  } catch (err) {
    console.error('Error cargando _AdminNav.html:', err);
  }
}

function actualizarBadgeNavPendientes(cantidad) {
  const badge = document.getElementById('adminNavPendientesBadge');
  if (!badge) return;
  const total = Number(cantidad || 0);
  badge.textContent = total;
  badge.classList.toggle('d-none', total <= 0);
}

function renderizarAlertaPendientes(cantidad, lista = []) {
  const cont = document.getElementById('alertaTecnicosPendientes');
  if (!cont) return;

  const total = Number(cantidad || 0);
  actualizarBadgeNavPendientes(total);

  if (total <= 0) {
    cont.innerHTML = `
      <div class="alert-ok-highlight p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          <div class="rounded-circle d-flex align-items-center justify-content-center bg-success bg-opacity-25" style="width: 42px; height: 42px; color: #4ade80;">
            <i class="bi bi-patch-check-fill fs-5"></i>
          </div>
          <div>
            <div class="fw-bold text-white" style="font-size: 0.95rem;">Validaciones al día</div>
            <div style="font-size: 0.82rem; color: #cbd5e1;">No hay técnicos pendientes de aprobación en este momento.</div>
          </div>
        </div>
        <a href="Validaciones.html" class="btn btn-outline-success btn-sm rounded-pill px-3 fw-semibold">
          Ir a Validaciones <i class="bi bi-arrow-right ms-1"></i>
        </a>
      </div>
    `;
    return;
  }

  const chipsHtml = (Array.isArray(lista) ? lista.slice(0, 4) : []).map(t => `
    <span class="badge bg-dark border border-warning border-opacity-50 px-2 py-1" style="color: #fde68a; font-size: 0.74rem;">
      <i class="bi bi-person-exclamation me-1"></i>${escaparHtml(t.nombre)} (${escaparHtml(t.categoria || 'Técnico')})
    </span>
  `).join('');

  const extraHtml = total > 4
    ? `<span class="badge bg-warning bg-opacity-25 text-warning border border-warning" style="font-size: 0.74rem;">+${total - 4} más</span>`
    : '';

  cont.innerHTML = `
    <div class="alert-pending-highlight p-3 p-md-4 d-flex flex-wrap align-items-center justify-content-between gap-3" role="alert">
      <div class="d-flex align-items-start gap-3">
        <div class="rounded-circle d-flex align-items-center justify-content-center bg-warning bg-opacity-25 flex-shrink-0" style="width: 48px; height: 48px; color: #fbbf24;">
          <i class="bi bi-exclamation-triangle-fill fs-4"></i>
        </div>
        <div>
          <div class="fw-bold fs-6" style="color: #fde68a;">
            ¡Atención! ${total} ${total === 1 ? 'técnico pendiente' : 'técnicos pendientes'} de aprobación
          </div>
          <div class="mt-1 mb-2" style="font-size: 0.84rem; color: #f8fafc;">
            Revisa la documentación de los aspirantes para habilitar su acceso a la plataforma.
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${chipsHtml}${extraHtml}
          </div>
        </div>
      </div>
      <a href="Validaciones.html" class="btn btn-warning fw-bold text-dark rounded-pill px-4 py-2 flex-shrink-0">
        <i class="bi bi-patch-check-fill me-1"></i> Validar Técnicos Ahora
      </a>
    </div>
  `;
}

function renderizarKpis(kpis = {}) {
  const usuarios = Number(kpis.usuarios_registrados || 0);
  const clientes = Number(kpis.clientes_registrados || 0);
  const activosUsr = Number(kpis.usuarios_activos || 0);
  const tecnicosActivos = Number(kpis.tecnicos_activos || 0);
  const tecnicosTotales = Number(kpis.tecnicos_totales || 0);
  const solTotales = Number(kpis.solicitudes_totales || 0);
  const solActivas = Number(kpis.solicitudes_activas || 0);
  const solCompletadas = Number(kpis.solicitudes_completadas || 0);
  const solCanceladas = Number(kpis.solicitudes_canceladas || 0);
  const pendientes = Number(kpis.validaciones_pendientes || 0);
  const volumenCop = Number(kpis.volumen_completado_cop || 0);

  document.getElementById('kpiUsuariosRegistrados').textContent = usuarios;
  document.getElementById('kpiUsuariosSub').textContent = `${clientes} clientes • ${activosUsr} cuentas activas`;

  document.getElementById('kpiTecnicosActivos').textContent = tecnicosActivos;
  document.getElementById('kpiTecnicosSub').textContent = `${tecnicosActivos} verificados de ${tecnicosTotales} registrados`;

  document.getElementById('kpiSolicitudesTotales').textContent = solTotales;
  document.getElementById('kpiSolicitudesSub').textContent = `${solActivas} activas • ${solCompletadas} completadas`;

  document.getElementById('kpiValidacionesPendientes').textContent = pendientes;
  document.getElementById('kpiValidacionesSub').textContent = pendientes > 0
    ? `${pendientes} por revisar en Validaciones`
    : 'Sin aspirantes pendientes';

  document.getElementById('metricActivas').textContent = solActivas;
  document.getElementById('metricCompletadas').textContent = solCompletadas;
  document.getElementById('metricCanceladas').textContent = solCanceladas;
  document.getElementById('metricVolumenCop').textContent = formatearCop(volumenCop);
}

function renderizarGraficaCategorias(categorias = []) {
  const badge = document.getElementById('badgeTotalCategorias');
  const lista = document.getElementById('listaCategoriasResumen');
  const canvas = document.getElementById('chartServiciosCategoria');

  if (badge) {
    badge.textContent = `${categorias.length} ${categorias.length === 1 ? 'categoría' : 'categorías'}`;
  }

  const paleta = ['#00d2ff', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#ec4899'];

  if (lista) {
    if (!categorias.length) {
      lista.innerHTML = `<div style="font-size: 0.8rem; color: #94a3b8;">Sin categorías registradas.</div>`;
    } else {
      lista.innerHTML = categorias.map((c, idx) => {
        const color = paleta[idx % paleta.length];
        return `
          <div class="d-flex justify-content-between align-items-center" style="font-size: 0.8rem;">
            <span class="text-white">
              <i class="bi bi-circle-fill me-2" style="color: ${color}; font-size: 0.55rem;"></i>${escaparHtml(c.nombre)}
            </span>
            <span style="color: #cbd5e1;">
              <strong class="text-info">${Number(c.total_solicitudes)}</strong> serv. ·
              <strong style="color: #4ade80;">${Number(c.tecnicos_activos)}</strong> téc.
            </span>
          </div>
        `;
      }).join('');
    }
  }

  if (!canvas || typeof Chart === 'undefined') return;

  if (chartCategoriasInstance) {
    chartCategoriasInstance.destroy();
  }

  const labels = categorias.map(c => c.nombre);
  const valoresSolicitudes = categorias.map(c => Number(c.total_solicitudes || 0));
  const hayDatos = valoresSolicitudes.some(v => v > 0);

  chartCategoriasInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: hayDatos ? labels : ['Sin solicitudes aún'],
      datasets: [{
        label: 'Solicitudes',
        data: hayDatos ? valoresSolicitudes : [1],
        backgroundColor: hayDatos ? labels.map((_, i) => paleta[i % paleta.length]) : ['#1e293b'],
        borderColor: '#0e172a',
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: '#cbd5e1',
            boxWidth: 10,
            padding: 12,
            font: { size: 11, family: 'Inter' }
          }
        },
        tooltip: {
          enabled: hayDatos
        }
      }
    }
  });
}

function renderizarGraficaMensuales(mensuales = []) {
  const canvas = document.getElementById('chartSolicitudesMensuales');
  const badge = document.getElementById('badgeTendenciaMensual');

  const totalPeriodo = mensuales.reduce((acc, m) => acc + Number(m.total || 0), 0);
  if (badge) {
    badge.textContent = `${totalPeriodo} ${totalPeriodo === 1 ? 'solicitud' : 'solicitudes'} (6 meses)`;
  }

  if (!canvas || typeof Chart === 'undefined') return;

  if (chartMensualesInstance) {
    chartMensualesInstance.destroy();
  }

  chartMensualesInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: mensuales.map(m => m.etiqueta),
      datasets: [
        {
          label: 'Total Solicitudes',
          data: mensuales.map(m => Number(m.total || 0)),
          backgroundColor: 'rgba(0, 210, 255, 0.78)',
          borderColor: '#00d2ff',
          borderWidth: 1,
          borderRadius: 6
        },
        {
          label: 'Completadas',
          data: mensuales.map(m => Number(m.completadas || 0)),
          backgroundColor: 'rgba(16, 185, 129, 0.82)',
          borderColor: '#10b981',
          borderWidth: 1,
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: {
            color: '#cbd5e1',
            boxWidth: 12,
            font: { size: 11, family: 'Inter' }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8', font: { size: 11, family: 'Inter' } }
        },
        y: {
          beginAtZero: true,
          ticks: {
            stepSize: 1,
            precision: 0,
            color: '#94a3b8',
            font: { size: 11, family: 'Inter' }
          },
          grid: { color: 'rgba(255, 255, 255, 0.06)' }
        }
      }
    }
  });
}

function obtenerBadgeEstadoAdmin(estadoRaw) {
  const estado = String(estadoRaw || 'Pendiente').trim();
  switch (estado) {
    case 'Completado':
      return `<span class="badge bg-success bg-opacity-25 text-success border border-success rounded-pill">${escaparHtml(estado)}</span>`;
    case 'Cancelado':
      return `<span class="badge bg-danger bg-opacity-25 text-danger border border-danger rounded-pill">${escaparHtml(estado)}</span>`;
    case 'Pendiente':
      return `<span class="badge bg-warning bg-opacity-25 text-warning border border-warning rounded-pill">${escaparHtml(estado)}</span>`;
    default:
      return `<span class="badge bg-info bg-opacity-25 text-info border border-info rounded-pill">${escaparHtml(estado)}</span>`;
  }
}

function renderizarSolicitudesRecientes(recientes = []) {
  const tbody = document.getElementById('tbodySolicitudesRecientes');
  if (!tbody) return;

  if (!Array.isArray(recientes) || recientes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4" style="color: #94a3b8;">No hay solicitudes registradas aún.</td></tr>`;
    return;
  }

  tbody.innerHTML = recientes.map(r => `
    <tr>
      <td><span class="badge bg-info bg-opacity-25 text-info">#${Number(r.id)}</span></td>
      <td class="text-white fw-semibold">${escaparHtml(r.cliente)}</td>
      <td style="color: #cbd5e1;">${escaparHtml(r.tecnico)}</td>
      <td><span class="badge bg-dark border border-secondary" style="color: #cbd5e1;">${escaparHtml(r.categoria)}</span></td>
      <td style="color: #cbd5e1;">${escaparHtml(r.modalidad)}</td>
      <td class="fw-semibold" style="color: #4ade80;">${formatearCop(r.costo)}</td>
      <td>${obtenerBadgeEstadoAdmin(r.estado)}</td>
    </tr>
  `).join('');
}

async function cargarDashboardAdmin(esManual = false) {
  const btnRefrescar = document.getElementById('btnRefrescarDashboard');
  try {
    if (esManual && btnRefrescar) {
      btnRefrescar.disabled = true;
    }

    const res = await fetch(API_ADMIN_DASHBOARD, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    });

    if (res.status === 401 || res.status === 403) {
      window.location.replace('../login.html');
      return;
    }

    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.mensaje || 'No se pudieron cargar las métricas administrativas.');
    }

    mostrarErrorDashboard('');

    const navNombre = document.getElementById('adminNombreNav');
    if (navNombre && data.admin?.nombre) {
      navNombre.textContent = data.admin.nombre;
    }

    const actEl = document.getElementById('adminActualizadoEn');
    if (actEl && data.actualizado_en) {
      const hora = String(data.actualizado_en).split(' ')[1] || data.actualizado_en;
      actEl.textContent = `En vivo · ${hora}`;
    }

    renderizarAlertaPendientes(data.kpis?.validaciones_pendientes, data.tecnicos_pendientes);
    renderizarKpis(data.kpis);
    renderizarGraficaCategorias(data.servicios_por_categoria || []);
    renderizarGraficaMensuales(data.solicitudes_mensuales || []);
    renderizarSolicitudesRecientes(data.solicitudes_recientes || []);
  } catch (err) {
    console.error('Error en dashboard admin:', err);
    mostrarErrorDashboard(err.message || 'Error al cargar el panel administrativo.');
  } finally {
    if (btnRefrescar) {
      btnRefrescar.disabled = false;
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await cargarBarraNavegacionAdmin('dashboard');
  await cargarDashboardAdmin();

  document.getElementById('btnRefrescarDashboard')?.addEventListener('click', () => {
    cargarDashboardAdmin(true);
  });

  // Actualización automática en tiempo real cada 30s mientras la pestaña esté visible
  autoRefreshTimer = setInterval(() => {
    if (!document.hidden) {
      cargarDashboardAdmin(false);
    }
  }, 30000);
});
