// Formulário de entrar, usado na página inicial e na janela de login do gerador.
// Manda o link mágico para o e-mail ou abre o Google.

(() => {

const loginForm = document.getElementById('loginForm');
const btnLogin = document.getElementById('btnLogin');
const formMensagem = document.getElementById('formMensagem');

const btnGoogle = document.getElementById('btnGoogle');
const entrarGoogle = document.getElementById('entrarGoogle');
const avisoSpam = document.getElementById('avisoSpam');
const ajudaApp = document.getElementById('ajudaApp');
const ESPERA_REENVIO_S = 60; // o Supabase só aceita um novo envio por minuto

function mostrar(texto, erro) {
    formMensagem.style.color = erro ? '#FF5555' : '#D4AF37';
    formMensagem.textContent = texto;
}

// Fora do Brasil a frase "crie sem cadastro" não vale.
const notaCadastro = document.getElementById('notaCadastro');
if (notaCadastro) {
    Forja.loginAntesDeCriar().then((sim) => {
        if (sim) notaCadastro.textContent = 'É grátis. Entre com o Google ou e-mail para criar.';
    });
}

// Na página inicial, quem já está logado vai direto para o gerador.
if (document.body.dataset.pagina === 'inicio') {
    Forja.sessao().then((s) => {
        if (s) window.location.href = 'gerador.html';
        else window.Medir?.ligar();
    }).catch(() => {});
}

const parametros = new URLSearchParams(window.location.search);
if (Forja.linkVencido || parametros.get('link') === 'vencido') {
    mostrar('Esse link venceu ou já foi usado. Peça um novo abaixo.', true);
} else if (Forja.falhaLogin || parametros.get('link') === 'falhou') {
    mostrar('Não foi possível entrar. Tente de novo.', true);
} else if (parametros.has('pagamento')) {
    mostrar('Recebemos o retorno do seu pagamento. Entre com o mesmo e-mail da compra para ver seus créditos.');
}

// Voltou da tela do Google pelo botão "voltar" do navegador: destrava o botão.
window.addEventListener('pageshow', () => { btnGoogle.disabled = false; });

Forja.googleDisponivel().then((sim) => {
    entrarGoogle.hidden = !sim;
}).catch(() => {});

btnGoogle.addEventListener('click', async () => {
    window.Medir?.etapa('comecou_entrar');
    window.Medir?.etapa('pediu_entrar');
    if (Forja.navegadorDeApp()) {
        ajudaApp.hidden = false; // fica na tela caso o app não deixe abrir sozinho
        Forja.abrirForaDoApp();
        return;
    }
    btnGoogle.disabled = true;
    try {
        await Forja.entrarComGoogle();
    } catch (error) {
        mostrar(error.message, true);
        btnGoogle.disabled = false;
    }
});

// Libera o botão de novo depois de um minuto, para quem não recebeu.
function esperarReenvio(segundos) {
    if (segundos <= 0) {
        btnLogin.disabled = false;
        btnLogin.textContent = 'Reenviar link';
        return;
    }
    btnLogin.textContent = `Reenviar em ${segundos}s`;
    setTimeout(() => esperarReenvio(segundos - 1), 1000);
}

loginForm.addEventListener('focusin', (event) => {
    if (event.target.matches('input')) window.Medir?.etapa('comecou_entrar');
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nome = document.getElementById('nome')?.value.trim();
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
        window.Medir?.etapa('pediu_entrar');
        mostrar(`Pronto! Enviamos o link para ${email}.`);
        avisoSpam.hidden = false;
        esperarReenvio(ESPERA_REENVIO_S);
    } catch (error) {
        mostrar(error.message, true);
        btnLogin.disabled = false;
        btnLogin.textContent = 'Receber link de acesso';
    }
});
})();
