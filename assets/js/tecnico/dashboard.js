document.addEventListener("DOMContentLoaded", async () => {
    try {
        // Petición al backend para traer los datos del técnico (ID 1 de prueba)
        const respuesta = await fetch('../../backend/controllers/TecnicoDashboardController.php?id=1');
        const resultado = await respuesta.json();

        if (!resultado.success) {
            throw new Error(resultado.message);
        }

        const { tecnico, catalogo, solicitudes, estadisticas } = resultado;

        // 1. Rellenar Información del Perfil
        document.querySelector("h4.fw-bold.text-white").textContent = tecnico.NombreCompleto;
        document.querySelector(".text-light.small.mb-1 strong").textContent = `${tecnico.CategoriaNombre} - ${tecnico.ServiciosOfrecidos ?? ''}`;
        
        // Actualizar estadísticas de texto en el perfil
        const spansPerfil = document.querySelectorAll(".card-panel .d-flex.flex-wrap.gap-3.text-secondary.small span");
        if (spansPerfil.length >= 3) {
            spansPerfil[0].innerHTML = `<i class="bi bi-star-fill text-warning me-1"></i> Calificación: <strong class="text-white">${Number(tecnico.CalificacionPromedio).toFixed(1)} / 5.0</strong>`;
            spansPerfil[1].innerHTML = `<i class="bi bi-award text-info me-1"></i> Experiencia: <strong class="text-white">${tecnico.AnosExperiencia} Años</strong>`;
            spansPerfil[2].innerHTML = `<i class="bi bi-telephone text-success me-1"></i> Tel: <strong class="text-white">${tecnico.Telefono}</strong>`;
        }

        // 2. Rellenar Modalidad y Tarifas
        if (tecnico.TieneUbicacionFisica == 1) {
            document.querySelector(".box-interno strong").textContent = tecnico.DireccionFisica || "No especificada";
        }
        
        // Tarifas
        const h4Tarifas = document.querySelectorAll(".box-interno h4");
        if (h4Tarifas.length >= 2) {
            h4Tarifas[0].textContent = `$${Number(tecnico.PrecioBaseVisita).toLocaleString("es-CO")} COP`;
            h4Tarifas[1].textContent = tecnico.TarifaPorHoraMax ? `$${Number(tecnico.TarifaPorHoraMax).toLocaleString("es-CO")} COP` : "No definida";
        }

        // 3. Rellenar Tarjetas de Resumen (Estadísticas)
        const statNums = document.querySelectorAll(".stat-card h3");
        if (statNums.length >= 4) {
            statNums[0].textContent = estadisticas.totales;
            statNums[1].textContent = estadisticas.pendientes;
            statNums[2].textContent = estadisticas.publicados;
            statNums[3].textContent = `$${estadisticas.ingresosMes.toLocaleString("es-CO")}`;
        }

        // 4. Renderizar Catálogo Dinámicamente
        const contenedorCatalogo = document.querySelector("#catalogo .row.g-4");
        if (contenedorCatalogo) {
            contenedorCatalogo.innerHTML = ""; // Limpiar estáticos
            
            if (catalogo.length === 0) {
                contenedorCatalogo.innerHTML = `<p class="text-secondary text-center py-3">No tienes trabajos publicados en tu catálogo.</p>`;
            } else {
                catalogo.forEach(item => {
                    const imagenSrc = item.UrlImagen ? `../../${item.UrlImagen}` : "https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=600&q=80";
                    const col = document.createElement("div");
                    col.className = "col-md-4";
                    col.innerHTML = `
                        <div class="box-interno overflow-hidden h-100 d-flex flex-column justify-content-between">
                            <div>
                                <div class="position-relative">
                                    <img src="${imagenSrc}" class="w-100" style="height: 170px; object-fit: cover;" alt="Trabajo">
                                    <span class="badge bg-dark bg-opacity-75 position-absolute top-0 end-0 m-2">${item.FechaCreacion.split(' ')[0]}</span>
                                </div>
                                <div class="p-3">
                                    <h6 class="fw-bold text-white mb-2">${item.Titulo}</h6>
                                    <p class="text-secondary small mb-0">${item.Descripcion ?? ''}</p>
                                </div>
                            </div>
                            <div class="p-3 pt-0 d-flex justify-content-between align-items-center">
                                <div>
                                    <span class="text-secondary d-block" style="font-size: 10px;">Precio / Cotización Ref:</span>
                                    <strong class="text-success fs-5">$${Number(item.Precio).toLocaleString("es-CO")} COP</strong>
                                </div>
                                <button class="btn btn-outline-danger btn-sm rounded-circle"><i class="bi bi-trash"></i></button>
                            </div>
                        </div>
                    `;
                    contenedorCatalogo.appendChild(col);
                });
            }
        }

        // 5. Renderizar Tabla de Solicitudes Dinámicamente
        const tbodySolicitudes = document.querySelector(".table-custom tbody");
        if (tbodySolicitudes) {
            tbodySolicitudes.innerHTML = ""; // Limpiar estáticas

            if (solicitudes.length === 0) {
                tbodySolicitudes.innerHTML = `<tr><td colspan="8" class="text-center text-secondary py-3">No tienes solicitudes de clientes asignadas.</td></tr>`;
            } else {
                solicitudes.forEach(sol => {
                    const tr = document.createElement("tr");
                    tr.innerHTML = `
                        <td><span class="badge bg-info bg-opacity-25 text-info">#${sol.Id}</span></td>
                        <td>
                            <strong class="d-block text-white">${sol.NombreCliente}</strong>
                            <span class="text-secondary small"><i class="bi bi-wallet2 me-1"></i> ${sol.MetodoPago ?? 'No especificado'}</span>
                        </td>
                        <td>
                            <span class="text-info small d-block"><i class="bi bi-tools me-1"></i> ${sol.TipoServicio}</span>
                            <span class="text-secondary small"><i class="bi bi-geo-alt text-danger me-1"></i> ${sol.Direccion ?? 'Local'}</span>
                        </td>
                        <td>
                            <strong class="d-block text-white">${sol.DescripcionProblema}</strong>
                            <span class="text-secondary small d-block">Specs: ${sol.Especificaciones ?? 'Ninguna'}</span>
                            <span class="badge bg-warning bg-opacity-25 text-warning border border-warning mt-1">${sol.NivelUrgencia}</span>
                        </td>
                        <td class="text-secondary small">
                            <i class="bi bi-clock me-1"></i> ${sol.FechaProgramada ?? 'Por definir'}
                        </td>
                        <td>
                            <strong class="text-success">${sol.CostoEstimado ? '$' + Number(sol.CostoEstimado).toLocaleString("es-CO") : 'Por Cotizar'}</strong>
                        </td>
                        <td>
                            <span class="badge bg-warning bg-opacity-25 text-warning rounded-pill">${sol.Estado}</span>
                        </td>
                        <td>
                            <button class="btn btn-warning btn-sm fw-bold w-100 mb-1 text-dark"><i class="bi bi-calculator me-1"></i> Cotizar</button>
                            <div class="d-flex gap-1">
                                <select class="form-select form-select-sm bg-dark text-light border-secondary" style="font-size: 11px;">
                                    <option>${sol.Estado}</option>
                                </select>
                                <button class="btn btn-outline-secondary btn-sm"><i class="bi bi-eye"></i></button>
                                <button class="btn btn-outline-secondary btn-sm"><i class="bi bi-chat"></i></button>
                            </div>
                        </td>
                    `;
                    tbodySolicitudes.appendChild(tr);
                });
            }
        }

    } catch (error) {
        console.error("Error al cargar los datos del panel:", error);
    }
});