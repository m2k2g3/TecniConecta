const formRegistro = document.getElementById("formRegistro");
const btnRegistrar = document.getElementById("btnRegistrar");

formRegistro.addEventListener("submit", async (e) => {
    e.preventDefault();

    const pass = formRegistro.password.value;
    const confirmar = formRegistro.confirmar_password.value;

    if (pass !== confirmar) {
        alert("Las contraseñas no coinciden.");
        return;
    }

    // Usamos FormData para poder enviar el archivo junto con los textos
    const datos = new FormData(formRegistro);

    try {
        btnRegistrar.disabled = true;
        btnRegistrar.textContent = "Enviando registro...";

        const respuesta = await fetch("../backend/registro.php", {
            method: "POST",
            body: datos
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            throw new Error(resultado.message);
        }

        alert(resultado.message);
        window.location.href = "login.html";

    } catch (error) {
        alert(error.message);
        btnRegistrar.disabled = false;
        btnRegistrar.innerHTML = '<i class="bi bi-check-circle-fill me-2"></i> Completar Registro';
    }
});