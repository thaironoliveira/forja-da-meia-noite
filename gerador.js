/*
 * gerador.js
 * A Tabela Quadrada (grátis) é desenhada aqui no navegador.
 * A Roda, o Selo Planetário e o SVG (Premium) vêm do servidor, que desconta
 * o crédito antes de devolver o desenho. Antes disso a pessoa vê um exemplo borrado, sorteado.
 * O navegador só mostra o saldo; quem decide é o servidor.
 */

const $ = (id) => document.getElementById(id);

const statusTextoEl = $('statusTexto');
const creditosContadorEl = $('creditosContador');
const creditosInfoEl = $('creditosInfo');
const linkComprar = $('linkComprar');
const contaEmailEl = $('contaEmail');
const btnGerar = $('btnGerar');
const inputIntencao = $('intencao');
const tela = $('telaSigilo');
const btnDownloadPNG = $('btnDownloadPNG');
const btnDownloadSVG = $('btnDownloadSVG');
const cortinaPrevia = $('cortinaPrevia');
const btnDesbloquear = $('btnDesbloquear');
const planetasBox = $('planetas');
const historicoBox = $('historico');
const historicoLista = $('historicoLista');
const premiumModal = $('premiumModal');
const overlay = $('overlay');

const MAX_TEXTO = 200;
const TAMANHO = 300;
const ESCALA_PNG = 4; // PNG final com 1200 x 1200 px, bom para impressão e tatuagem
inputIntencao.maxLength = MAX_TEXTO;

// Mesmas cores do servidor (netlify/lib/sigilo.js)
const CORES = {
    dourado: '#D4AF37',
    prata: '#C9CED6',
    vermelho: '#C0282D',
    branco: '#F5F1E6',
    preto: '#141414'
};
const COR_FUNDO = { escuro: '#0A0A0C', claro: '#F7F3EA' };

tela.width = TAMANHO;
tela.height = TAMANHO;

// Estado vindo do servidor
let isPremium = false;
let creditos = 0;

// O que está na tela: o pedido e o resultado ({ tipo: 'tabela', numeros } ou { tipo: 'svg', svg })
let pedidoAtual = null;
let resultadoAtual = null;
// Sigilos Premium já pagos (chave -> svg), para não cobrar nem mostrar planos de novo pelo mesmo
const pagos = new Map();
// O saldo só vale depois que o servidor respondeu
let perfilCarregado = false;
// Uma ação por vez: forjar, desbloquear, baixar SVG e abrir do histórico mexem na mesma tela
let ocupado = false;
// Sem login a pessoa só cria e vê o sigilo grátis
let logado = false;
let loginAntes = false; // fora do Brasil, o login vem antes até do sigilo grátis
let sessaoResolvida;
const sessaoPronta = new Promise((resolve) => { sessaoResolvida = resolve; });

async function umaPorVez(acao) {
    if (ocupado) return;
    ocupado = true;
    try {
        await acao();
    } finally {
        ocupado = false;
    }
}

function valorMarcado(nome) {
    const marcado = document.querySelector(`input[name="${nome}"]:checked`);
    return marcado ? marcado.value : undefined;
}

function lerPedido() {
    const metodo = valorMarcado('metodo');
    return {
        texto: inputIntencao.value,
        metodo,
        planeta: metodo === 'planetaria' ? valorMarcado('planeta') : undefined,
        cor: valorMarcado('cor') || 'dourado',
        fundo: valorMarcado('fundo') || 'transparente'
    };
}

function chaveDo(p) {
    return [p.metodo, p.planeta || '', p.cor, p.fundo, p.texto].join('|');
}

// Volta do Mercado Pago: aprovado (sucesso) ou Pix/boleto ainda em análise (pendente).
const voltaPagamento = new URLSearchParams(window.location.search).get('pagamento');
const veioDoPagamento = voltaPagamento === 'sucesso' || voltaPagamento === 'pendente';
const ESPERA_PAGAMENTO_MS = 5000;
const TENTATIVAS_PAGAMENTO = 36; // cerca de 3 minutos

/* ---------------- STATUS DO USUÁRIO ---------------- */

function atualizarStatusHUD() {
    creditosInfoEl.hidden = false;
    linkComprar.hidden = isPremium;
    if (isPremium) {
        statusTextoEl.textContent = 'Mestre Forjador';
        creditosContadorEl.textContent = 'Ilimitado';
    } else {
        statusTextoEl.textContent = 'Iniciado';
        creditosContadorEl.textContent = creditos;
    }
}

function aplicarPerfil(perfil) {
    perfilCarregado = true;
    isPremium = Boolean(perfil.premium);
    creditos = isPremium ? 0 : Number(perfil.creditos) || 0;
    contaEmailEl.textContent = perfil.email || '';
    $('linkPainel').hidden = !perfil.dono; // só um atalho: quem protege o painel é o servidor
    Forja.marcarDono(Boolean(perfil.dono));
    atualizarStatusHUD();
    mostrarCortina(!cortinaPrevia.hidden); // o botão da prévia acompanha o saldo novo
}

// Saldo guardado pela página de planos antes de ir ao Mercado Pago (vale por 1 hora).
function saldoAntesDoPagamento(saldoAgora) {
    try {
        const guardado = JSON.parse(localStorage.getItem('forjaSaldoAntes') || 'null');
        if (guardado && Date.now() - guardado.em < 60 * 60 * 1000) return guardado.creditos;
    } catch (e) { /* ignora */ }
    return saldoAgora;
}

function encerrarEspera() {
    try { localStorage.removeItem('forjaSaldoAntes'); } catch (e) { /* ignora */ }
    history.replaceState(null, '', window.location.pathname);
}

// Antes de decidir entre prévia, planos ou sigilo, precisa do saldo de verdade.
async function garantirPerfil() {
    if (!perfilCarregado) aplicarPerfil(await Forja.api('perfil'));
}

async function carregarPerfil(tentativas = 0, creditosAntes = null) {
    try {
        const perfil = await Forja.api('perfil');
        aplicarPerfil(perfil);

        // Depois do pagamento o aviso do Mercado Pago pode demorar um pouco.
        // A tela consulta o saldo sozinha até o crédito aparecer.
        if (!veioDoPagamento) return;
        if (creditosAntes === null) {
            creditosAntes = saldoAntesDoPagamento(perfil.creditos);
        }
        if (creditosAntes === 'premium') {
            encerrarEspera();
            return;
        }
        const chegou = (perfil.premium || perfil.creditos > creditosAntes);
        if (chegou || tentativas >= TENTATIVAS_PAGAMENTO) {
            encerrarEspera();
            if (!chegou) {
                statusTextoEl.textContent = 'Pagamento em análise';
                alert('Ainda não vimos um crédito novo. Se o seu saldo já está certo, não precisa fazer nada. ' +
                    'Se não, o Mercado Pago ainda está confirmando o pagamento. ' +
                    'Os créditos entram sozinhos assim que ele for aprovado: é só abrir o site de novo daqui a pouco.');
            }
            return;
        }
        statusTextoEl.textContent = 'Confirmando pagamento...';
        setTimeout(() => carregarPerfil(tentativas + 1, creditosAntes), ESPERA_PAGAMENTO_MS);
    } catch (error) {
        console.error('Erro ao carregar perfil:', error.message);
        // Uma falha no meio da espera do pagamento não pode encerrar a espera.
        if (veioDoPagamento && error.status !== 401 && tentativas < TENTATIVAS_PAGAMENTO) {
            statusTextoEl.textContent = 'Confirmando pagamento...';
            setTimeout(() => carregarPerfil(tentativas + 1, creditosAntes), ESPERA_PAGAMENTO_MS);
            return;
        }
        statusTextoEl.textContent = 'não carregou. Recarregue a página para ver seus créditos.';
        creditosInfoEl.hidden = true;
    }
}

async function sessaoComInsistencia() {
    for (let tentativa = 1; ; tentativa++) {
        try {
            return await Forja.sessao();
        } catch (error) {
            if (tentativa >= 3) throw error;
            await new Promise((r) => setTimeout(r, 1500));
        }
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    let s;
    try {
        s = await sessaoComInsistencia();
    } catch (error) {
        // Sem conexão não é o mesmo que sem login. Fica na página: o link do e-mail
        // só vale uma vez e continua no endereço para quando a pessoa recarregar.
        console.error('Sessão:', error.message);
        $('statusUsuario').hidden = false;
        sessaoResolvida();
        statusTextoEl.textContent = 'não carregou. Recarregue a página para entrar.';
        creditosInfoEl.hidden = true;
        return;
    }
    logado = Boolean(s);
    loginAntes = !logado && await Forja.loginAntesDeCriar();
    if (loginAntes) $('visitanteTexto').textContent = 'Entre com o Google ou e-mail para criar seu sigilo grátis.';
    $('visitanteBox').hidden = logado;
    $('statusUsuario').hidden = !logado;
    $('contaBox').hidden = !logado;
    const entrarComGoogle = new URLSearchParams(window.location.search).get('entrar') === 'google';
    sessaoResolvida();
    await restaurarSigilo();

    if (!logado) {
        window.Medir?.ligar();
        window.Medir?.etapa('abriu_gerador');
        if (Forja.linkVencido || Forja.falhaLogin || veioDoPagamento) abrirLogin('voltar'); // o motivo aparece no formulário
        else if (entrarComGoogle) continuarNoGoogle();
        return;
    }
    carregarHistorico();
    await carregarPerfil(); // antes de medir: é aqui que o aparelho do dono é marcado
    window.Medir?.ligar();
    window.Medir?.etapa('abriu_gerador');
    window.Medir?.etapa('entrou');
});

/* ---------------- VISITANTE SEM LOGIN ---------------- */

// No Brasil, quem ainda não entrou cria e vê o sigilo grátis, e o login é pedido para baixar
// e para o Premium. Fora do Brasil, o login é pedido antes de criar.
const TEXTOS_LOGIN = {
    baixar: ['Seu sigilo está pronto!', 'Entre para baixar. É grátis e o seu sigilo fica guardado enquanto isso.'],
    criar: ['Entre para criar', 'Seu sigilo é grátis. Entre e ele aparece aqui, pronto para baixar.'],
    premium: ['Estilo Premium', 'Entre para ver um exemplo deste estilo e desbloquear o seu.'],
    voltar: ['Entrar', 'Entre com o mesmo e-mail de antes para ver seus créditos e sigilos.']
};
const FUNDOS = ['transparente', 'escuro', 'claro'];

function abrirLogin(motivo) {
    guardarSigilo();
    [$('loginTitulo').textContent, $('loginTexto').textContent] = TEXTOS_LOGIN[motivo];
    overlay.style.display = 'block';
    $('loginModal').style.display = 'block';
    if (motivo === 'baixar') window.Medir?.etapa('quis_baixar');
}

// Neste navegador, guarda o pedido inteiro por até 1 hora (volta do Google ou do link do e-mail). No endereço, para o caso de o login
// terminar em outro navegador, vão só os números, a cor e o fundo: nunca o texto da intenção.
function guardarSigilo() {
    const codigo = pedidoAtual && resultadoAtual && resultadoAtual.tipo === 'tabela'
        ? `${pedidoAtual.cor}-${pedidoAtual.fundo}-${resultadoAtual.numeros.join('')}` : '';
    Forja.volta.busca = codigo && `?sigilo=${codigo}`;
    try {
        if (pedidoAtual) localStorage.setItem('forjaPendente', JSON.stringify({ ...pedidoAtual, codigo, em: Date.now() }));
    } catch (e) { /* sem espaço guardado, vale o que está no endereço */ }
}

function marcar(nome, valor) {
    const campo = [...document.querySelectorAll(`input[name="${nome}"]`)].find((r) => r.value === valor);
    if (campo) campo.checked = true;
}

async function restaurarSigilo() {
    let codigo = new URLSearchParams(window.location.search).get('sigilo');
    let pendente = null;
    try {
        pendente = JSON.parse(localStorage.getItem('forjaPendente') || 'null');
        const venceu = pendente && !(Date.now() - pendente.em < 60 * 60 * 1000);
        if (logado || venceu) localStorage.removeItem('forjaPendente');
        if (venceu) pendente = null;
    } catch (e) { /* ignora */ }
    if (window.location.search && !veioDoPagamento) history.replaceState(null, '', window.location.pathname);
    if (pedidoAtual) return; // a pessoa já forjou outro enquanto a página carregava

    // Quem veio do Instagram para este navegador só tem o código, também na volta do Google.
    if (!codigo && pendente && !pendente.texto) codigo = pendente.codigo;
    const partes = /^([a-z]+)-([a-z]+)-([1-9]{1,21})$/.exec(codigo || '');

    if (pendente && pendente.texto) {
        inputIntencao.value = pendente.texto;
        ['metodo', 'planeta', 'cor', 'fundo'].forEach((nome) => marcar(nome, pendente[nome]));
        planetasBox.hidden = valorMarcado('metodo') !== 'planetaria';
        // Escrito agora na página inicial: vale como tocar em "Forjar", e conta uma vez só.
        const { novo, ...guardado } = pendente;
        try {
            if (novo && !logado) localStorage.setItem('forjaPendente', JSON.stringify(guardado));
        } catch (e) { /* ignora */ }
        if (logado || novo || (pendente.metodo === 'tabela' && !loginAntes)) await umaPorVez(() => forjar(!novo));
    } else if (partes && Object.hasOwn(CORES, partes[1]) && FUNDOS.includes(partes[2])) {
        const [, cor, fundo, numeros] = partes;
        marcar('cor', cor);
        marcar('fundo', fundo);
        pedidoAtual = { texto: '', metodo: 'tabela', planeta: undefined, cor, fundo };
        resultadoAtual = { tipo: 'tabela', numeros: [...numeros].map(Number) };
        mostrarPassos('', resultadoAtual.numeros);
        await mostrarNaTela(pedidoAtual, resultadoAtual);
        mostrarDownloads(true);
    }
    if (!pedidoAtual) return;
    $('avisoPronto').hidden = !logado || !resultadoAtual;
    tela.scrollIntoView({ block: 'center' });
}

// Veio do Instagram para o navegador do celular pelo botão do Google: segue direto para o login.
async function continuarNoGoogle() {
    guardarSigilo();
    try {
        if (!Forja.navegadorDeApp() && await Forja.googleDisponivel()) {
            await Forja.entrarComGoogle();
            return;
        }
    } catch (error) {
        console.error('Google:', error.message);
    }
    abrirLogin(resultadoAtual ? 'baixar' : 'voltar');
}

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
    $('debugLetras').textContent = letras;
    $('debugNumeros').textContent = (numeros || []).join(' - ');
}

/* ---------------- DESENHO ---------------- */

const PONTOS_SIGILO_TABELA = {
    1: { x: 150, y: 250 }, 2: { x: 250, y: 50 }, 3: { x: 50, y: 150 },
    4: { x: 50, y: 50 }, 5: { x: 150, y: 150 }, 6: { x: 250, y: 250 },
    7: { x: 250, y: 150 }, 8: { x: 50, y: 250 }, 9: { x: 150, y: 50 }
};

// Desenha a Tabela Quadrada em qualquer canvas, na escala pedida.
function desenharTabelaEm(c, escala, numeros, cor, fundo) {
    const g = c.getContext('2d');
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(escala, 0, 0, escala, 0, 0);
    if (COR_FUNDO[fundo]) {
        g.fillStyle = COR_FUNDO[fundo];
        g.fillRect(0, 0, TAMANHO, TAMANHO);
    }

    g.strokeStyle = '#333';
    g.lineWidth = 1;
    g.beginPath();
    [100, 200].forEach((p) => {
        g.moveTo(p, 0); g.lineTo(p, 300);
        g.moveTo(0, p); g.lineTo(300, p);
    });
    g.stroke();

    g.fillStyle = cor;
    g.globalAlpha = 0.3;
    g.font = 'bold 20px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 1; i <= 9; i++) {
        const pos = PONTOS_SIGILO_TABELA[i];
        g.fillText(String(i), pos.x, pos.y);
    }
    g.globalAlpha = 1;

    if (numeros.length) {
        g.beginPath();
        g.strokeStyle = cor;
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.shadowColor = cor;
        g.shadowBlur = 5 * escala;

        const inicio = PONTOS_SIGILO_TABELA[numeros[0]];
        g.moveTo(inicio.x + 5, inicio.y);
        g.arc(inicio.x, inicio.y, 5, 0, 2 * Math.PI);
        for (let i = 1; i < numeros.length; i++) {
            const a = PONTOS_SIGILO_TABELA[numeros[i - 1]];
            const b = PONTOS_SIGILO_TABELA[numeros[i]];
            g.moveTo(a.x, a.y);
            g.lineTo(b.x, b.y);
        }
        const fim = PONTOS_SIGILO_TABELA[numeros[numeros.length - 1]];
        g.moveTo(fim.x, fim.y);
        g.lineTo(fim.x + 8, fim.y + 8);
        g.stroke();
    }
    g.restore();
}

function svgParaDataUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function desenharSvgEm(c, escala, svg) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const g = c.getContext('2d');
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, c.width, c.height);
            g.drawImage(img, 0, 0, TAMANHO * escala, TAMANHO * escala);
            resolve();
        };
        img.onerror = reject;
        img.src = svgParaDataUrl(svg);
    });
}

// Traço preto em fundo transparente some na tela escura: mostra sobre um fundo claro.
// Vale só para a tela, o arquivo baixado continua transparente.
function precisaDeTelaClara(cor, fundo) {
    return cor === 'preto' && fundo === 'transparente';
}

async function mostrarNaTela(pedido, resultado) {
    tela.className = `metodo-${pedido.metodo}`;
    tela.classList.toggle('tela-clara', precisaDeTelaClara(pedido.cor, pedido.fundo));
    if (resultado.tipo === 'tabela') {
        desenharTabelaEm(tela, 1, resultado.numeros, CORES[pedido.cor], pedido.fundo);
    } else {
        await desenharSvgEm(tela, 1, resultado.svg);
    }
}

/* ---------------- DOWNLOADS ---------------- */

function baixarArquivo(href, nome) {
    const a = document.createElement('a');
    a.href = href;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

function mostrarDownloads(mostrar) {
    btnDownloadPNG.style.display = mostrar ? 'block' : 'none';
    btnDownloadSVG.style.display = mostrar ? 'block' : 'none';
    $('dicaBaixar').hidden = !mostrar || logado;
    $('avisoPronto').hidden = true;
}

// PNG grande (1200 px), desenhado de novo em alta resolução.
btnDownloadPNG.addEventListener('click', async (event) => {
    event.preventDefault();
    if (!pedidoAtual || !resultadoAtual) return;
    await sessaoPronta;
    if (!logado) {
        abrirLogin('baixar');
        return;
    }
    const grande = document.createElement('canvas');
    grande.width = TAMANHO * ESCALA_PNG;
    grande.height = TAMANHO * ESCALA_PNG;
    if (resultadoAtual.tipo === 'tabela') {
        desenharTabelaEm(grande, ESCALA_PNG, resultadoAtual.numeros, CORES[pedidoAtual.cor], pedidoAtual.fundo);
    } else {
        await desenharSvgEm(grande, ESCALA_PNG, resultadoAtual.svg);
    }
    grande.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        baixarArquivo(url, 'sigilo_forja_da_meia_noite.png');
        window.Medir?.etapa('baixou');
        setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, 'image/png');
});

function baixarSvg(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    baixarArquivo(url, 'sigilo_forja_da_meia_noite.svg');
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

btnDownloadSVG.addEventListener('click', (event) => {
    event.preventDefault();
    umaPorVez(baixarSvgAtual); // também evita cobrar duas vezes em cliques seguidos
});

async function baixarSvgAtual() {
    if (!pedidoAtual) return;
    await sessaoPronta;
    if (!logado) {
        abrirLogin('baixar');
        return;
    }
    if (!pedidoAtual.texto) {
        // O sigilo veio pelo endereço, sem o texto, e o SVG é feito no servidor a partir dele.
        alert('Para baixar em SVG, digite sua intenção de novo e toque em "Forjar Sigilo". Nenhum crédito foi usado.');
        return;
    }

    // Já pago (Roda, Selo ou histórico): baixa sem cobrar de novo.
    const pago = pagos.get(chaveDo(pedidoAtual));
    if (pago) {
        baixarSvg(pago);
        return;
    }
    try {
        await garantirPerfil();
        if (semCredito()) {
            abrirModalPremium();
            return;
        }
        if (!isPremium && !confirm('Você gostaria de gastar 1 crédito Premium para baixar este sigilo em SVG?')) {
            return;
        }
        const resultado = await pedirPremium(pedidoAtual);
        baixarSvg(resultado.svg);
    } catch (error) {
        tratarErro(error);
    }
}

/* ---------------- PREMIUM ---------------- */

function semCredito() {
    return !isPremium && creditos <= 0;
}

function mostrarCortina(mostrar) {
    cortinaPrevia.hidden = !mostrar;
    btnDesbloquear.textContent = semCredito()
        ? 'Ver planos para desbloquear'
        : 'Desbloquear por 1 crédito';
}

// Pede ao servidor o sigilo verdadeiro. Ele desconta 1 crédito (se não for ilimitado).
async function pedirPremium(pedido) {
    const resultado = await Forja.api('gerar-sigilo', { method: 'POST', body: pedido });
    if (resultado.premium) {
        isPremium = true;
    } else if (typeof resultado.creditos === 'number') {
        creditos = resultado.creditos;
    }
    atualizarStatusHUD();
    pagos.set(chaveDo(pedido), resultado.svg);
    carregarHistorico();
    return resultado;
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

async function revelar(pedido) {
    await mostrarRevelado(pedido, await pedirPremium(pedido));
}

async function mostrarRevelado(pedido, resultado) {
    resultadoAtual = { tipo: 'svg', svg: resultado.svg };
    await mostrarNaTela(pedido, resultadoAtual);
    mostrarPassos(resultado.letras, resultado.numeros);
    window.Medir?.etapa('forjou');
    mostrarCortina(false);
    mostrarDownloads(true);
}

/* ---------------- ESCOLHAS ---------------- */

document.querySelectorAll('input[name="metodo"]').forEach((radio) => {
    radio.addEventListener('change', () => {
        planetasBox.hidden = valorMarcado('metodo') !== 'planetaria';
    });
});

/* ---------------- BOTÃO FORJAR ---------------- */

btnGerar.addEventListener('click', () => umaPorVez(() => forjar()));

async function forjar(restaurando = false) {
    const pedido = lerPedido();
    const { letras, numeros } = processarTexto(pedido.texto);
    if (!numeros.length) {
        alert('Digite uma intenção com pelo menos uma consoante.');
        return;
    }
    if ((pedido.cor === 'preto' && pedido.fundo === 'escuro') || (pedido.cor === 'branco' && pedido.fundo === 'claro')) {
        alert('Com essa cor e esse fundo o sigilo quase não aparece. Troque um dos dois.');
        return;
    }
    await sessaoPronta;
    mostrarDownloads(false);
    mostrarCortina(false);
    pedidoAtual = pedido;
    resultadoAtual = null;
    if (loginAntes || (!logado && pedido.metodo !== 'tabela')) {
        abrirLogin(pedido.metodo === 'tabela' ? 'criar' : 'premium');
        return;
    }

    if (pedido.metodo === 'tabela') {
        resultadoAtual = { tipo: 'tabela', numeros };
        mostrarPassos(letras, numeros);
        await mostrarNaTela(pedido, resultadoAtual);
        mostrarDownloads(true);
        if (!restaurando) Forja.contar('sigilo_gratis');
        window.Medir?.etapa('forjou');
        return;
    }

    btnGerar.disabled = true;
    btnGerar.textContent = 'Forjando...';
    try {
        const pago = pagos.get(chaveDo(pedido));
        if (!pago) await garantirPerfil();
        if (pago) {
            await mostrarRevelado(pedido, { svg: pago, letras, numeros }); // já pago: sem cobrar de novo
        } else if (isPremium) {
            await revelar(pedido);
        } else {
            const { svg } = await Forja.api('previa-sigilo', { method: 'POST', body: pedido });
            await mostrarNaTela(pedido, { tipo: 'svg', svg });
            mostrarPassos('(revelado ao desbloquear)', []);
            mostrarCortina(true);
            window.Medir?.etapa('forjou');
        }
    } catch (error) {
        tratarErro(error);
    } finally {
        btnGerar.disabled = false;
        btnGerar.textContent = 'Forjar Sigilo';
    }
}

btnDesbloquear.addEventListener('click', () => umaPorVez(desbloquear));

async function desbloquear() {
    if (!pedidoAtual) return;
    // A prévia é só um exemplo, então a pessoa não teria como notar que o crédito
    // iria para o texto ou a cor de antes.
    if (chaveDo(lerPedido()) !== chaveDo(pedidoAtual)) {
        alert('Você mudou o texto ou as opções depois de forjar. Toque em "Forjar Sigilo" de novo antes de desbloquear. Nenhum crédito foi usado.');
        return;
    }
    if (semCredito()) {
        abrirModalPremium();
        return;
    }
    btnDesbloquear.disabled = true;
    btnDesbloquear.textContent = 'Revelando...';
    try {
        await revelar(pedidoAtual);
    } catch (error) {
        tratarErro(error);
    } finally {
        btnDesbloquear.disabled = false;
        mostrarCortina(!cortinaPrevia.hidden);
    }
}

/* ---------------- HISTÓRICO ---------------- */

const NOMES_METODO = { tabela: 'Tabela', roda: 'Roda Numérica', planetaria: 'Selo Planetário' };
const NOMES_PLANETA = { venus: 'Vênus', marte: 'Marte', jupiter: 'Júpiter', sol: 'Sol' };

async function carregarHistorico() {
    try {
        const { sigilos } = await Forja.api('meus-sigilos');
        historicoLista.replaceChildren();
        historicoBox.hidden = !sigilos.length;
        sigilos.forEach((item) => {
            pagos.set(chaveDo(pedidoDoHistorico(item)), item.svg);
            historicoLista.appendChild(cartaoDoHistorico(item));
        });
    } catch (error) {
        console.error('Histórico:', error.message);
    }
}

function cartaoDoHistorico(item) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'historico-item';

    const img = document.createElement('img');
    img.src = svgParaDataUrl(item.svg);
    img.alt = '';
    if (precisaDeTelaClara(item.cor, fundoDoSvg(item.svg))) img.className = 'tela-clara';
    const titulo = document.createElement('span');
    titulo.className = 'historico-texto';
    titulo.textContent = item.texto; // textContent: o texto da pessoa nunca vira HTML
    const detalhe = document.createElement('span');
    detalhe.className = 'historico-detalhe';
    const estilo = NOMES_METODO[item.metodo] || item.metodo;
    detalhe.textContent = item.planeta ? `${estilo} · ${NOMES_PLANETA[item.planeta] || item.planeta}` : estilo;

    botao.append(img, titulo, detalhe);
    botao.addEventListener('click', () => umaPorVez(() => abrirDoHistorico(item)));
    return botao;
}

function fundoDoSvg(svg) {
    if (!svg.includes('<rect width="300"')) return 'transparente';
    return svg.includes(COR_FUNDO.claro) ? 'claro' : 'escuro';
}

function pedidoDoHistorico(item) {
    return {
        texto: item.texto,
        metodo: item.metodo,
        planeta: item.planeta || undefined,
        cor: item.cor,
        fundo: fundoDoSvg(item.svg)
    };
}

async function abrirDoHistorico(item) {
    pedidoAtual = pedidoDoHistorico(item);
    resultadoAtual = { tipo: 'svg', svg: item.svg };
    inputIntencao.value = item.texto;
    mostrarCortina(false);
    mostrarPassos('', []);
    await mostrarNaTela(pedidoAtual, resultadoAtual);
    mostrarDownloads(true);
    tela.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------------- MODAL, CONTA E LOGOUT ---------------- */

function abrirModalPremium() {
    overlay.style.display = 'block';
    premiumModal.style.display = 'block';
}
function fecharModais() {
    overlay.style.display = 'none';
    premiumModal.style.display = 'none';
    $('loginModal').style.display = 'none';
}
$('btnCloseModal').addEventListener('click', fecharModais);
$('btnFecharLogin').addEventListener('click', fecharModais);
$('btnJaTenhoConta').addEventListener('click', () => abrirLogin('voltar'));
overlay.addEventListener('click', fecharModais);
$('btnIrParaPlanos').addEventListener('click', () => {
    window.location.href = 'pagamento.html';
});

$('btnSair').addEventListener('click', () => {
    if (confirm('Você tem certeza que deseja sair?')) {
        Forja.sair();
    }
});

$('btnApagarConta').addEventListener('click', async () => {
    const resposta = prompt(
        'Isto apaga sua conta, seus créditos e seu histórico de sigilos, e não tem volta.\n\n' +
        'Para confirmar, digite APAGAR:'
    );
    if (resposta === null) return;
    if (resposta.trim().toUpperCase() !== 'APAGAR') {
        alert('Conta mantida. Para apagar, digite APAGAR.');
        return;
    }
    try {
        await Forja.api('apagar-conta', { method: 'POST', body: { confirmacao: 'APAGAR' } });
        alert('Sua conta foi apagada.');
        await Forja.sair();
    } catch (error) {
        alert(error.message);
    }
});
