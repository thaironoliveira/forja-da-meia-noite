// Página de login: manda o link mágico para o e-mail.

const loginForm = document.getElementById('loginForm');
const btnLogin = document.getElementById('btnLogin');
const formMensagem = document.getElementById('formMensagem');

function mostrar(texto, erro) {
    formMensagem.style.color = erro ? '#FF5555' : '#D4AF37';
    formMensagem.textContent = texto;
}

// Quem já está logado vai direto para o gerador.
Forja.sessao().then((s) => {
    if (s) window.location.href = 'gerador.html';
}).catch(() => {});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nome = document.getElementById('nome').value.trim();
    const email = document.getElementById('email').value.trim();
    const whatsapp = document.getElementById('whatsapp').value.trim();

    if (!email) {
        mostrar('Por favor, insira seu e-mail.', true);
        return;
    }

    btnLogin.disabled = true;
    btnLogin.textContent = 'Enviando...';
    mostrar('');

    try {
        await Forja.enviarLink(email, nome, whatsapp);
        mostrar('Pronto! Abra o link que enviamos para o seu e-mail para entrar.');
        btnLogin.textContent = 'Link enviado';
    } catch (error) {
        mostrar(error.message, true);
        btnLogin.disabled = false;
        btnLogin.textContent = 'Receber link de acesso';
    }
});
