// assets/js/admin/reportes.js

const ADMIN_REPORTS_ENDPOINT = '../../backend/controllers/AdminReportesController.php?action=resumen';

let operationalChartInstance = null;
let ecosystemChartInstance = null;

function renderAdminName(admin) {
  if (!admin || !admin.nombre) return;
  const navName = document.getElementById('adminNavName');
  if (navName) navName.textContent = admin.nombre;
}

function renderOperationalReport(op = {}) {
  const completed = Number(op.completadas || 0);
  const inProgress = Number(op.en_curso || 0);
  const cancelled = Number(op.canceladas || 0);
  const total = completed + inProgress + cancelled;
  const successRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const rateBadge = document.getElementById('successRateBadge');
  if (rateBadge) rateBadge.textContent = `${successRate}% Tasa de Éxito`;

  const compEl = document.getElementById('countCompleted');
  const progEl = document.getElementById('countInProgress');
  const cancEl = document.getElementById('countCancelled');
  if (compEl) compEl.textContent = completed;
  if (progEl) progEl.textContent = inProgress;
  if (cancEl) cancEl.textContent = cancelled;

  const canvas = document.getElementById('operationalStatusChart');
  if (!canvas || typeof Chart === 'undefined') return;

  if (operationalChartInstance) {
    operationalChartInstance.destroy();
  }

  operationalChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Completadas', 'En Curso', 'Canceladas'],
      datasets: [{
        data: [completed, inProgress, cancelled],
        backgroundColor: ['#10b981', '#00b4ff', '#ef4444'],
        borderColor: '#0e172a',
        borderWidth: 3,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: '#cbd5e1',
            boxWidth: 10,
            padding: 16,
            font: { size: 11, family: 'Plus Jakarta Sans' }
          }
        }
      }
    }
  });
}

function renderEcosystemReport(eco = {}) {
  const approved = Number(eco.aprobados || 0);
  const pending = Number(eco.pendientes || 0);
  const suspended = Number(eco.suspendidos || 0);
  const totalTechs = approved + pending + suspended;

  const totalBadge = document.getElementById('registeredTechsBadge');
  if (totalBadge) {
    totalBadge.textContent = `${totalTechs} ${totalTechs === 1 ? 'Técnico Registrado' : 'Técnicos Registrados'}`;
  }

  const appLabel = document.getElementById('approvedTechsLabel');
  const penLabel = document.getElementById('pendingTechsLabel');
  const susLabel = document.getElementById('suspendedTechsLabel');
  if (appLabel) appLabel.textContent = `${approved} verificados`;
  if (penLabel) penLabel.textContent = `${pending} por revisar`;
  if (susLabel) susLabel.textContent = `${suspended} inactivos`;

  const canvas = document.getElementById('techniciansEcosystemChart');
  if (!canvas || typeof Chart === 'undefined') return;

  if (ecosystemChartInstance) {
    ecosystemChartInstance.destroy();
  }

  ecosystemChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: ['Aprobados', 'Pendientes', 'Suspendidos'],
      datasets: [{
        label: 'Técnicos',
        data: [approved, pending, suspended],
        backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
        borderRadius: 6,
        barThickness: 36
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8', font: { size: 11, family: 'Plus Jakarta Sans' } }
        },
        y: {
          beginAtZero: true,
          ticks: {
            stepSize: 1,
            color: '#8b9bb4',
            font: { size: 10, family: 'Plus Jakarta Sans' }
          },
          grid: { color: 'rgba(255, 255, 255, 0.06)' }
        }
      }
    }
  });
}

async function loadReportsData() {
  try {
    const response = await fetch(ADMIN_REPORTS_ENDPOINT, {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`El servidor respondió con contenido no válido (${response.status}).`);
    }

    const data = await response.json();
    if (!response.ok || data.ok === false) {
      throw new Error(data.mensaje || 'No se pudieron cargar los reportes.');
    }

    renderAdminName(data.admin);
    renderOperationalReport(data.operativo);
    renderEcosystemReport(data.ecosistema);
  } catch (error) {
    console.error('Error al cargar los datos de reportes:', error);
  }
}

document.addEventListener('DOMContentLoaded', loadReportsData);