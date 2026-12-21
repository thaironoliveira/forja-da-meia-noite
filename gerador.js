/*
 * gerador.js
 * A Tabela Quadrada (grátis) é desenhada aqui no navegador.
 * A Roda Numérica e o SVG (Premium) vêm do servidor, que desconta o crédito
 * antes de devolver o desenho. O navegador só mostra o saldo; quem decide é o servidor.
 */

const statusTextoEl = document.getElementById('statusTexto');
const creditosContadorEl = document.getElementById('creditosContador');
const btnSair = document.getElementById('btnSair');
const btnGerar = document.getElementById('btnGerar');
const inputIntencao = document.getElementById('intencao');
const tela = document.getElementById('telaSigilo');
const debugLetrasEl = document.getElementById('debugLetras');
const debugNumerosEl = document.getElementById('debugNumeros');
const btnDownloadPNG = document.getElementById('btnDownloadPNG');
const btnDownloadSVG = document.getElementById('btnDownloadSVG');
const cortinaPrevia = document.getElementById('cortinaPrevia');
const btnDesbloquear = document.getElementById('btnDesbloquear');
const planetasBox = document.getElementById('planetas');
const premiumModal = document.getElementById('premiumModal');
const overlay = document.getElementById('overlay');
const btnCloseModal = document.getElementById('btnCloseModal');
const btnVerPlanos = document.getElementById('btnIrParaPlanos');

const DOURADO = '#D4AF37';
const MAX_TEXTO = 200;
inputIntencao.maxLength = MAX_TEXTO;

tela.width = 300;
tela.height = 300;
const ctx = tela.getContext('2d');

// Estado vindo do servidor
let isPremium = false;
let creditos = 0;
// Último resultado Premium (para não cobrar de novo pelo mesmo sigilo)
let ultimoPremium = null; // { chave, svg }
// Pedido do sigilo que está na tela agora: { texto, metodo, planeta }
let pedidoAtual = null;

function chaveDo(pedido) {
    return `${pedido.metodo}|${pedido.planeta || ''}|${pedido.texto}`;
}

function lerPedido() {
    const metodo = document.querySelector('input[name="metodo"]:checked').value;
    const planeta = metodo === 'planetaria'
        ? document.querySelector('input[name="planeta"]:checked').value
        : undefined;
    return { texto: inputIntencao.value, metodo, planeta };
}

const veioDoPagamento = new URLSearchParams(window.location.search).get('pagamento') === 'sucesso';

/* ---------------- STATUS DO USUÁRIO ---------------- */

function atualizarStatusHUD() {
    if (isPremium) {
        statusTextoEl.textContent = 'Mestre Forjador';
        creditosContadorEl.textContent = 'Ilimitado';
    } else {
        statusTextoEl.textContent = 'Iniciado';
        creditosContadorEl.textContent = creditos;
    }
}

function aplicarPerfil(perfil) {
    isPremium = Boolean(perfil.premium);
    creditos = isPremium ? 0 : Number(perfil.creditos) || 0;
    atualizarStatusHUD();
}

async function carregarPerfil(tentativas = 0, creditosAntes = null) {
    try {
        const perfil = await Forja.api('perfil');
        aplicarPerfil(perfil);

        // Depois do pagamento o webhook pode demorar alguns segundos.
        const mudou = creditosAntes === null || perfil.premium || perfil.creditos !== creditosAntes;
        if (veioDoPagamento && tentativas === 0) {
            statusTextoEl.textContent = 'Confirmando pagamento...';
            creditosContadorEl.textContent = 'aguarde';
            setTimeout(() => carregarPerfil(1, perfil.creditos), 3000);
        } else if (veioDoPagamento && !mudou && tentativas < 6) {
            setTimeout(() => carregarPerfil(tentativas + 1, creditosAntes), 3000);
        } else if (veioDoPagamento) {
            history.replaceState(null, '', window.location.pathname);
        }
    } catch (error) {
        console.error('Erro ao carregar perfil:', error.message);
        statusTextoEl.textContent = 'Indisponível';
        creditosContadorEl.textContent = '?';
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const s = await Forja.sessao().catch(() => null);
    if (!s) {
        window.location.href = 'index.html';
        return;
    }
    carregarPerfil();
});

/* ---------------- TEXTO -> NÚMEROS ---------------- */

const mapaLetras = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9,
    J: 1, K: 2, L: 3, M: 4, N: 5, O: 6, P: 7, Q: 8, R: 9,
    S: 1, T: 2, U: 3, V: 4, W: 5, X: 6, Y: 7, Z: 8
};

function processarTexto(texto) {
    const soLetras = texto.slice(0, MAX_TEXTO).toUpperCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z]/g, '');
    const letras = [...new Set(soLetras.replace(/[AEIOU]/g, ''))].join('');
    const numeros = [...letras].map((l) => mapaLetras[l]).filter(Boolean);
    return { letras, numeros };
}

function mostrarPassos(letras, numeros) {
    debugLetrasEl.textContent = letras;
    debugNumerosEl.textContent = numeros.join(' - ');
}

/* ---------------- TABELA QUADRADA (grátis) ---------------- */

const PONTOS_SIGILO_TABELA = {
    1: { x: 150, y: 250 }, 2: { x: 250, y: 50 }, 3: { x: 50, y: 150 },
    4: { x: 50, y: 50 }, 5: { x: 150, y: 150 }, 6: { x: 250, y: 250 },
    7: { x: 250, y: 150 }, 8: { x: 50, y: 250 }, 9: { x: 150, y: 50 }
};

function desenharTabela(numeros) {
    tela.className = 'metodo-tabela';
    ctx.clearRect(0, 0, tela.width, tela.height);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    [100, 200].forEach((p) => {
        ctx.moveTo(p, 0); ctx.lineTo(p, 300);
        ctx.moveTo(0, p); ctx.lineTo(300, p);
    });
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = DOURADO;
    ctx.globalAlpha = 0.3;
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 1; i <= 9; i++) {
        const pos = PONTOS_SIGILO_TABELA[i];
        ctx.fillText(String(i), pos.x, pos.y);
    }
    ctx.restore();

    if (!numeros.length) return;

    ctx.beginPath();
    ctx.strokeStyle = DOURADO;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(212, 175, 55, 0.7)';
    ctx.shadowBlur = 5;

    const inicio = PONTOS_SIGILO_TABELA[numeros[0]];
    ctx.moveTo(inicio.x + 5, inicio.y);
    ctx.arc(inicio.x, inicio.y, 5, 0, 2 * Math.PI);
    for (let i = 1; i < numeros.length; i++) {
        const a = PONTOS_SIGILO_TABELA[numeros[i - 1]];
        const b = PONTOS_SIGILO_TABELA[numeros[i]];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
    }
    const fim = PONTOS_SIGILO_TABELA[numeros[numeros.length - 1]];
    ctx.moveTo(fim.x, fim.y);
    ctx.lineTo(fim.x + 8, fim.y + 8);
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
}

/* ---------------- RESULTADO PREMIUM (do servidor) ---------------- */

function svgParaDataUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function classeDaTela(metodo) {
    return metodo === 'tabela' ? 'metodo-tabela' : `metodo-${metodo}`;
}

function mostrarSvgNaTela(svg, metodo) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            tela.className = classeDaTela(metodo);
            ctx.clearRect(0, 0, tela.width, tela.height);
            ctx.drawImage(img, 0, 0, tela.width, tela.height);
            resolve();
        };
        img.onerror = reject;
        img.src = svgParaDataUrl(svg);
    });
}

function liberarDownloadPNG() {
    btnDownloadPNG.href = tela.toDataURL('image/png');
    btnDownloadPNG.style.display = 'block';
}

function liberarDownloadSVG(svg) {
    if (btnDownloadSVG.href.startsWith('blob:')) URL.revokeObjectURL(btnDownloadSVG.href);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    btnDownloadSVG.href = URL.createObjectURL(blob);
}

function esconderDownloads() {
    btnDownloadPNG.style.display = 'none';
    btnDownloadSVG.style.display = 'none';
    ultimoPremium = null;
    if (btnDownloadSVG.href.startsWith('blob:')) URL.revokeObjectURL(btnDownloadSVG.href);
    btnDownloadSVG.removeAttribute('href');
}

function mostrarCortina(mostrar) {
    cortinaPrevia.hidden = !mostrar;
    btnDesbloquear.textContent = semCredito()
        ? 'Ver planos para desbloquear'
        : 'Desbloquear por 1 crédito';
}

// Pede ao servidor o sigilo Premium verdadeiro. Ele desconta 1 crédito (se não for ilimitado).
async function pedirPremium(pedido) {
    const resultado = await Forja.api('gerar-sigilo', { method: 'POST', body: pedido });
    if (resultado.premium) {
        isPremium = true;
    } else if (typeof resultado.creditos === 'number') {
        creditos = resultado.creditos;
    }
    atualizarStatusHUD();
    ultimoPremium = { chave: chaveDo(pedido), svg: resultado.svg };
    liberarDownloadSVG(resultado.svg);
    return resultado;
}

function semCredito() {
    return !isPremium && creditos <= 0;
}

function tratarErro(error) {
    if (error.status === 402) {
        creditos = 0;
        atualizarStatusHUD();
        mostrarCortina(!cortinaPrevia.hidden);
        abrirModalPremium();
    } else {
        alert(error.message);
    }
}

function ocupado(botao, sim, texto) {
    botao.disabled = sim;
    if (texto) botao.textContent = texto;
}

// Revela o sigilo verdadeiro (gasta 1 crédito, exceto para ilimitado).
async function revelar(pedido) {
    const resultado = await pedirPremium(pedido);
    await mostrarSvgNaTela(resultado.svg, pedido.metodo);
    mostrarPassos(resultado.letras, resultado.numeros);
    mostrarCortina(false);
    liberarDownloadPNG();
    btnDownloadSVG.style.display = 'block';
}

/* ---------------- ESTILO E PLANETA ---------------- */

document.querySelectorAll('input[name="metodo"]').forEach((radio) => {
    radio.addEventListener('change', () => {
        planetasBox.hidden = lerPedido().metodo !== 'planetaria';
    });
});

/* ---------------- BOTÃO FORJAR ---------------- */

btnGerar.addEventListener('click', async () => {
    const pedido = lerPedido();
    const { letras, numeros } = processarTexto(pedido.texto);
    esconderDownloads();
    mostrarCortina(false);
    pedidoAtual = pedido;

    if (pedido.metodo === 'tabela') {
        mostrarPassos(letras, numeros);
        desenharTabela(numeros);
        liberarDownloadPNG();
        btnDownloadSVG.style.display = 'block';
        return;
    }

    if (!numeros.length) {
        alert('Digite uma intenção com pelo menos uma consoante.');
        return;
    }

    ocupado(btnGerar, true, 'Forjando...');
    try {
        if (isPremium) {
            // Ilimitado: vai direto ao sigilo verdadeiro.
            await revelar(pedido);
        } else {
            // Os outros veem a prévia borrada antes de decidir gastar o crédito.
            const { svg } = await Forja.api('previa-sigilo', { method: 'POST', body: pedido });
            await mostrarSvgNaTela(svg, pedido.metodo);
            mostrarPassos('(revelado ao desbloquear)', []);
            mostrarCortina(true);
        }
    } catch (error) {
        tratarErro(error);
    } finally {
        ocupado(btnGerar, false, 'Forjar Sigilo');
    }
});

btnDesbloquear.addEventListener('click', async () => {
    if (!pedidoAtual) return;
    if (semCredito()) {
        abrirModalPremium();
        return;
    }
    ocupado(btnDesbloquear, true, 'Revelando...');
    try {
        await revelar(pedidoAtual);
    } catch (error) {
        tratarErro(error);
    } finally {
        ocupado(btnDesbloquear, false);
        mostrarCortina(!cortinaPrevia.hidden);
    }
});

/* ---------------- DOWNLOAD SVG ---------------- */

function baixar(link) {
    const a = document.createElement('a');
    a.href = link;
    a.download = 'sigilo_forja_da_meia_noite.svg';
    document.body.appendChild(a);
    a.click();
    a.remove();
}

btnDownloadSVG.addEventListener('click', async (event) => {
    event.preventDefault();
    if (!pedidoAtual) return;

    // Já pago (ex.: Roda ou Selo recém-desbloqueado): baixa sem cobrar de novo.
    if (ultimoPremium && ultimoPremium.chave === chaveDo(pedidoAtual)) {
        baixar(btnDownloadSVG.href);
        return;
    }

    if (semCredito()) {
        abrirModalPremium();
        return;
    }

    if (!isPremium && !confirm('Você gostaria de gastar 1 crédito Premium para baixar este sigilo em SVG?')) {
        return;
    }

    try {
        await pedirPremium(pedidoAtual);
        baixar(btnDownloadSVG.href);
    } catch (error) {
        tratarErro(error);
    }
});

/* ---------------- MODAL E LOGOUT ---------------- */

function abrirModalPremium() {
    overlay.style.display = 'block';
    premiumModal.style.display = 'block';
}
function fecharModalPremium() {
    overlay.style.display = 'none';
    premiumModal.style.display = 'none';
}
btnCloseModal.addEventListener('click', fecharModalPremium);
overlay.addEventListener('click', fecharModalPremium);
btnVerPlanos.addEventListener('click', () => {
    window.location.href = 'pagamento.html';
});

btnSair.addEventListener('click', () => {
    if (confirm('Você tem certeza que deseja sair?')) {
        Forja.sair();
    }
});
