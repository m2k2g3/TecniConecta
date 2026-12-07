// assets/js/admin/reports.js
const API_ADMIN_REPORTS = '../../backend/controllers/AdminReportsController.php';

let chartCategorias = null;
let chartTendencia = null;

function formatearCOP(valor) {
    const num = Number(valor);
    if (!Number.isFinite(num)) return '$0 COP';
    return `$${num.toLocaleString('es-CO')} COP`;
}

function escaparTexto(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}

function mostrarAlertaReporte(mensaje, tipo = 'danger') {
    const cont = document.getElementById('reportesAlertContainer');
    if (!cont) return;

    const clase = tipo === 'success'
        ? 'alert-success border-success text-success bg-success bg-opacity-10'
        : 'alert-danger border-danger text-danger bg-danger bg-opacity-10';

    cont.innerHTML = `
        <div class="alert ${clase} d-flex justify-content-between align-items-center py-2 px-3 rounded-3 mb-4">
            <span class="small fw-semibold">${escaparTexto(mensaje)}</span>
            <button type="button" class="btn-close btn-close-white" onclick="this.parentElement.remove()"></button>
        </div>
    `;
}

async function cargarReportesAdmin() {
    const fechaInicio = document.getElementById('filtroFechaInicio')?.value || '';
    const fechaFin = document.getElementById('filtroFechaFin')?.value || '';

    try {
        const params = new URLSearchParams();
        if (fechaInicio) params.set('fecha_inicio', fechaInicio);
        if (fechaFin) params.set('fecha_fin', fechaFin);

        const res = await fetch(`${API_ADMIN_REPORTS}?${params.toString()}`);
        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || 'No se pudieron obtener los reportes.');
        }

        if (data.rango) {
            const inpIni = document.getElementById('filtroFechaInicio');
            const inpFin = document.getElementById('filtroFechaFin');
            if (inpIni && !inpIni.value) inpIni.value = data.rango.fechaInicio;
            if (inpFin && !inpFin.value) inpFin.value = data.rango.fechaFin;
        }

        renderizarKPIs(data.kpis);
        renderizarTablaPorcentajes(data.categorias);
        renderizarGraficos(data.categorias, data.tendencia);
    } catch (err) {
        console.error('Error en reportes admin:', err);
        mostrarAlertaReporte(err.message, 'danger');
    }
}

function renderizarKPIs(kpis) {
    const elTiempo = document.getElementById('kpiTiempoAtencion');
    const elCalif = document.getElementById('kpiCalificacionPromedio');
    const elResenas = document.getElementById('kpiTotalResenas');
    const elTotalSol = document.getElementById('kpiTotalSolicitudes');
    const elCompletadas = document.getElementById('kpiCompletadas');
    const elVolumen = document.getElementById('kpiVolumenCOP');

    if (elTiempo) elTiempo.textContent = `${Number(kpis.tiempoPromedioHoras || 0).toFixed(1)} hrs`;
    if (elCalif) elCalif.textContent = `${Number(kpis.calificacionPromedio || 0).toFixed(2)} / 5.0`;
    if (elResenas) elResenas.textContent = `${kpis.totalResenas || 0} reseñas`;
    if (elTotalSol) elTotalSol.textContent = kpis.totalSolicitudes ?? 0;
    if (elCompletadas) elCompletadas.textContent = `${kpis.completadas ?? 0} completadas`;
    if (elVolumen) elVolumen.textContent = formatearCOP(kpis.volumenCOP || 0);
}

function renderizarTablaPorcentajes(categorias) {
    const tbody = document.getElementById('tbodyCategoriasPorcentaje');
    if (!tbody) return;

    if (!Array.isArray(categorias) || categorias.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center text-secondary py-3">Sin datos de categorías en el rango seleccionado.</td></tr>`;
        return;
    }

    tbody.innerHTML = categorias.map(cat => `
        <tr>
            <td class="fw-semibold text-white">${escaparTexto(cat.nombre)}</td>
            <td class="text-info fw-bold">${cat.cantidad}</td>
            <td>
                <div class="d-flex align-items-center gap-2">
                    <div class="progress flex-grow-1" style="height: 8px; background-color: #0b1120;">
                        <div class="progress-bar bg-primary" role="progressbar" style="width: ${Number(cat.porcentaje)}%;"></div>
                    </div>
                    <span class="badge bg-primary bg-opacity-25 text-info">${Number(cat.porcentaje).toFixed(1)}%</span>
                </div>
            </td>
        </tr>
    `).join('');
}

function renderizarGraficos(categorias, tendencia) {
    if (typeof Chart === 'undefined') return;

    const canvasCat = document.getElementById('chartCategoriasDemanda');
    if (canvasCat) {
        if (chartCategorias) chartCategorias.destroy();

        const labels = categorias.map(c => `${c.nombre} (${Number(c.porcentaje).toFixed(1)}%)`);
        const valores = categorias.map(c => Number(c.porcentaje));
        const colores = ['#3b82f6', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#ef4444', '#ec4899'];

        chartCategorias = new Chart(canvasCat, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: valores,
                    backgroundColor: colores.slice(0, labels.length),
                    borderColor: '#111c33',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#e2e8f0', boxWidth: 12, padding: 14 }
                    },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => ` ${ctx.parsed}% de demanda`
                        }
                    }
                }
            }
        });
    }

    const canvasTend = document.getElementById('chartTendenciaSolicitudes');
    if (canvasTend) {
        if (chartTendencia) chartTendencia.destroy();

        const fechas = (tendencia || []).map(t => t.fecha);
        const totales = (tendencia || []).map(t => Number(t.total || 0));
        const completadas = (tendencia || []).map(t => Number(t.completadas || 0));

        chartTendencia = new Chart(canvasTend, {
            type: 'bar',
            data: {
                labels: fechas,
                datasets: [
                    {
                        label: 'Solicitudes Creadas',
                        data: totales,
                        backgroundColor: 'rgba(59, 130, 246, 0.7)',
                        borderColor: '#3b82f6',
                        borderWidth: 1,
                        borderRadius: 6
                    },
                    {
                        label: 'Completadas',
                        data: completadas,
                        backgroundColor: 'rgba(16, 185, 129, 0.7)',
                        borderColor: '#10b981',
                        borderWidth: 1,
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148, 163, 184, 0.1)' } },
                    y: { beginAtZero: true, ticks: { color: '#94a3b8', precision: 0 }, grid: { color: 'rgba(148, 163, 184, 0.1)' } }
                },
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } }
                }
            }
        });
    }
}

function aplicarRangoRapido(dias) {
    const finInput = document.getElementById('filtroFechaFin');
    const inicioInput = document.getElementById('filtroFechaInicio');
    if (!finInput || !inicioInput) return;

    const hoy = new Date();
    const fechaFinStr = hoy.toISOString().split('T')[0];

    const desde = new Date(hoy);
    desde.setDate(hoy.getDate() - dias);
    const fechaInicioStr = desde.toISOString().split('T')[0];

    finInput.value = fechaFinStr;
    inicioInput.value = fechaInicioStr;
    cargarReportesAdmin();
}

document.addEventListener('DOMContentLoaded', () => {
    const formFiltros = document.getElementById('formFiltrosTiempo');
    if (formFiltros) {
        formFiltros.addEventListener('submit', (e) => {
            e.preventDefault();
            cargarReportesAdmin();
        });
    }

    document.querySelectorAll('[data-rango-dias]').forEach(btn => {
        btn.addEventListener('click', () => {
            const dias = Number(btn.dataset.rangoDias || 30);
            aplicarRangoRapido(dias);
        });
    });

    cargarReportesAdmin();
});