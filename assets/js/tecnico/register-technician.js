// === VALIDACIÓN Y REGISTRO DE TÉCNICO ===
const formRegistro = document.getElementById('formRegistro');

if (formRegistro) {
    formRegistro.addEventListener('submit', async (e) => {
        e.preventDefault();

        const password = formRegistro.querySelector('input[name="password"]').value;
        const confirmarPassword = formRegistro.querySelector('input[name="confirmar_password"]').value;

        if (password !== confirmarPassword) {
            alert('Las contraseñas no coinciden. Por favor, revísalas.');
            return;
        }

        const formData = new FormData(formRegistro);
        const submitBtn = document.getElementById('btnRegistrar');

        try {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Enviando registro...';
            }

            const respuesta = await fetch('../../backend/controllers/registro_technician.php', {
                method: 'POST',
                body: formData
            });

            const resultado = await respuesta.json();

            if (!resultado.success) {
                throw new Error(resultado.message || 'Error en el servidor.');
            }

            alert(resultado.message);
            window.location.href = '../login.html';

        } catch (error) {
            alert('Error: ' + error.message);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="bi bi-check-circle-fill me-2"></i> Completar Registro';
            }
        }
    });
}