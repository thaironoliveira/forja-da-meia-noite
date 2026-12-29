// Painel do dono. A página não guarda nenhum número: tudo vem da função "painel",
// que só responde para a conta marcada como dona no banco.

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const FUSO = 'America/Sao_Paulo';

const reais = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (v) => Number(v).toLocaleString('pt-BR');
const plural = (n, um, varios) => `${numero(n)} ${Number(n) === 1 ? um : varios}`;
const diaCurto = (dia) => dia.split('-').reverse().slice(0, 2).join('/'); // 2026-12-24 -> 24/12
const quando = (data) => new Date(data).toLocaleString('pt-BR', {
    timeZone: FUSO, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit'
});

function el(nome, texto) {
    const e = document.createElement(nome);
    if (texto !== undefined) e.textContent = texto;
    return e;
}

function svgEl(nome, atributos, texto) {
    const e = document.createElementNS(SVG, nome);
    Object.entries(atributos).forEach(([k, v]) => e.setAttribute(k, v));
    if (texto !== undefined) e.textContent = texto;
    return e;
}

// Topo do eixo: um número par e redondo, para o meio também ser inteiro.
function topoDoEixo(maior) {
    if (maior <= 4) return 4;
    const base = 10 ** Math.floor(Math.log10(maior));
    return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((t) => t >= maior && t % 2 === 0) || maior * 2;
}

let ultimosDias = [];
let dados = null; // última resposta da função "painel"

function desenharGrafico() {
    const caixa = $('grafico');
    const dica = $('dica');
    dica.hidden = true;
    caixa.querySelector('svg')?.remove();
    const largura = caixa.clientWidth;
    if (!largura || !ultimosDias.length) return;

    const altura = 200;
    const m = { topo: 34, base: 22, esq: 34 };
    const areaH = altura - m.topo - m.base;
    const passo = (largura - m.esq) / ultimosDias.length;
    const larguraBarra = Math.min(24, Math.max(2, passo - 2));
    const topo = topoDoEixo(Math.max(...ultimosDias.map((d) => d.visitas)));
    const y = (v) => m.topo + areaH - (v / topo) * areaH;

    const svg = svgEl('svg', { viewBox: `0 0 ${largura} ${altura}`, role: 'group', 'aria-label': 'Visitas por dia' });
    [0, topo / 2, topo].forEach((v) => {
        svg.append(
            svgEl('line', { class: 'linha', x1: m.esq, x2: largura, y1: y(v), y2: y(v) }),
            svgEl('text', { x: m.esq - 8, y: y(v) + 4, 'text-anchor': 'end' }, numero(v))
        );
    });

    // Datas espaçadas o bastante para não encostar, sempre com a de hoje.
    const salto = Math.ceil(48 / passo);
    ultimosDias.forEach((d, i) => {
        const centro = m.esq + passo * (i + 0.5);
        const texto = `${diaCurto(d.dia)}: ${plural(d.visitas, 'visita', 'visitas')}`;
        const coluna = svgEl('g', { class: 'coluna' });
        const alvo = svgEl('rect', {
            class: 'alvo', x: centro - passo / 2, y: m.topo, width: passo, height: areaH,
            tabindex: 0, role: 'img', 'aria-label': texto
        });
        coluna.append(alvo);
        if (d.visitas > 0) {
            const h = (d.visitas / topo) * areaH;
            const r = Math.min(4, larguraBarra / 2, h);
            const x = centro - larguraBarra / 2;
            coluna.append(svgEl('path', {
                class: 'barra', 'pointer-events': 'none',
                d: `M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${larguraBarra - 2 * r}q${r},0 ${r},${r}v${h - r}z`
            }));
        }
        const mostrar = () => {
            dica.textContent = texto;
            dica.hidden = false;
            const meia = dica.offsetWidth / 2;
            dica.style.left = `${Math.min(largura - meia, Math.max(meia, centro))}px`;
        };
        alvo.addEventListener('pointerenter', mostrar);
        alvo.addEventListener('focus', mostrar);
        alvo.addEventListener('pointerleave', () => { dica.hidden = true; });
        alvo.addEventListener('blur', () => { dica.hidden = true; });
        svg.append(coluna);

        if ((ultimosDias.length - 1 - i) % salto === 0 && centro > m.esq + 10) {
            const ultimo = i === ultimosDias.length - 1;
            svg.append(svgEl('text', {
                x: ultimo ? Math.min(centro + 16, largura) : centro, y: altura - 4,
                'text-anchor': ultimo ? 'end' : 'middle'
            }, diaCurto(d.dia)));
        }
    });
    caixa.append(svg);
}

function mostrarPainel(p) {
    dados = p;
    const umDiaSo = p.inicio === p.fim;
    $('periodoTexto').textContent = umDiaSo
        ? `Mostrando só o dia ${diaCurto(p.inicio)}.`
        : `Mostrando de ${diaCurto(p.inicio)} a ${diaCurto(p.fim)}.`;
    if (p.visitas_de_fora) {
        $('periodoTexto').textContent += ` ${plural(p.visitas_de_fora, 'acesso de fora do Brasil não entrou', 'acessos de fora do Brasil não entraram')} nos números: quase sempre são robôs.`;
    }
    $('secaoDias').hidden = umDiaSo; // com um dia só, os números já estão no topo
    const soma = (campo) => p.dias.reduce((t, d) => t + Number(d[campo]), 0);
    ultimosDias = p.dias;

    ['visitas', 'contas', 'gratis', 'premium'].forEach((campo) => { $(campo).textContent = numero(soma(campo)); });
    $('vendas').replaceChildren(reais(soma('valor')), el('small', plural(soma('vendas'), 'compra', 'compras')));

    $('notaVisitas').textContent = 'Cada aparelho conta uma vez por dia. ' + (p.contando_desde
        ? `As visitas e os sigilos grátis são contados desde ${diaCurto(p.contando_desde)}.`
        : 'As visitas e os sigilos grátis começam a ser contados agora.');

    $('tabelaDias').replaceChildren(...[...p.dias].reverse().map((d) => {
        const tr = el('tr');
        tr.append(el('td', diaCurto(d.dia)), ...['visitas', 'contas', 'gratis', 'premium'].map((c) => el('td', numero(d[c]))),
            el('td', reais(d.valor)));
        return tr;
    }));

    const mostradas = p.contas.length;
    $('notaContas').textContent = p.total_contas > mostradas
        ? `As ${mostradas} contas com acesso mais recente, de ${numero(p.total_contas)} no total.`
        : `${plural(p.total_contas, 'conta', 'contas')} no total, da mais recente para a mais antiga. O último acesso é aproximado.`;
    $('listaContas').replaceChildren(...p.contas.map((c) => {
        const li = el('li');
        const detalhes = [
            c.ultimo_acesso ? `Último acesso ${quando(c.ultimo_acesso)}` : 'Nunca entrou',
            `conta criada ${quando(c.criada_em)}`,
            plural(c.premium, 'sigilo Premium', 'sigilos Premium'),
            Number(c.gasto) > 0 ? `gastou ${reais(c.gasto)}` : 'sem compras'
        ];
        li.append(el('strong', c.email), el('span', detalhes.join(' · ')));
        return li;
    }));

    $('mensagem').textContent = '';
    $('conteudo').hidden = false;
    desenharGrafico();
    mostrarEtapas();
    mostrarMapa();
}

/* ---------------- ETAPAS E MAPA DE CALOR ---------------- */

const porcento = (parte, todo) => (todo ? Math.min(100, Math.round((parte / todo) * 100)) : 0);

function linhaComBarra(nome, valor, largura, extra) {
    const li = el('li');
    const texto = el('div');
    texto.className = 'linha-texto';
    texto.append(el('span', nome), el('span', valor));
    const trilho = el('div');
    trilho.className = 'trilho';
    const barra = el('i');
    barra.style.width = `${largura}%`;
    trilho.append(barra);
    li.append(texto, trilho);
    if (extra) li.append(extra);
    return li;
}

// Sem medição no período, os números novos seriam zeros enganosos: melhor dizer isso.
function semMedicao() {
    return !dados.medindo_desde || dados.fim < dados.medindo_desde;
}

function avisoDaMedicao() {
    if (!dados.medindo_desde) return 'Ainda não há nada medido. Os números aparecem depois das próximas visitas.';
    const dia = diaCurto(dados.medindo_desde);
    if (dados.fim < dados.medindo_desde) return `Esta medição começou em ${dia}. Não há dados deste período.`;
    if (dados.inicio <= dados.medindo_desde) return `Esta medição começou em ${dia}, então o começo do período pode estar incompleto.`;
    return '';
}

function mostrarEtapas() {
    $('notaEtapas').textContent = [
        'Cada etapa conta uma vez por dia em cada aparelho. Quem abre o link do e-mail em outro navegador conta como outro aparelho.',
        avisoDaMedicao()
    ].join(' ').trim();
    const lista = semMedicao() ? [] : dados.etapas;
    const visitas = dados.etapas[0].total;

    // Maior perda até baixar: a partir daí (planos, pagamento) é normal ser uma parte pequena.
    const ateBaixar = lista.slice(0, lista.findIndex((e) => e.id === 'baixou') + 1);
    let pior = null;
    ateBaixar.forEach((e, i) => {
        const perda = i ? ateBaixar[i - 1].total - e.total : 0;
        if (perda > 0 && (!pior || perda > pior.perda)) pior = { id: e.id, perda };
    });
    $('etapas').replaceChildren(...lista.map((e) => {
        let extra;
        if (pior && pior.id === e.id) {
            extra = el('p', `Maior desistência: ${plural(pior.perda, 'pessoa parou', 'pessoas pararam')} antes desta etapa.`);
            extra.className = 'perda';
        }
        const pc = porcento(e.total, visitas);
        return linhaComBarra(e.nome, `${numero(e.total)} (${pc}%)`, pc, extra);
    }));
}

const LARGURA_TELA = { celular: 390, computador: 1100 };
let mapaAtual = 0;

async function mostrarMapa() {
    const esteMapa = ++mapaAtual;
    const { paginas, pontos } = dados.mapa;
    if (!$('mapaPagina').options.length) {
        Object.entries(paginas).forEach(([id, p]) => $('mapaPagina').append(new Option(p.nome, id)));
    }
    const nomePagina = $('mapaPagina').value;
    const tela = $('mapaTela').value;
    const pagina = paginas[nomePagina];
    const daqui = pontos.filter((p) => p.pagina === nomePagina && p.tela === tela);
    const toques = daqui.filter((p) => p.tipo === 'clique');
    const vistos = Object.fromEntries(daqui.filter((p) => p.tipo === 'visto').map((p) => [p.zona, Number(p.total)]));
    const abertas = vistos.pagina || 0;

    $('mapaConteudo').hidden = semMedicao();
    const resumo = `${plural(abertas, 'aparelho abriu', 'aparelhos abriram')} esta página e houve ${plural(toques.reduce((t, p) => t + Number(p.total), 0), 'toque', 'toques')}.`;
    $('notaMapa').textContent = [semMedicao() ? '' : resumo, avisoDaMedicao()].join(' ').trim();
    if (semMedicao()) return;

    $('listaVistos').replaceChildren(...Object.entries(pagina.secoes).map(([id, nome]) => {
        const pc = porcento(vistos[id] || 0, abertas);
        return linhaComBarra(nome, `${numero(vistos[id] || 0)} (${pc}%)`, pc);
    }));

    const porZona = new Map();
    toques.forEach((p) => porZona.set(p.zona, (porZona.get(p.zona) || 0) + Number(p.total)));
    const ordem = [...porZona].sort((a, b) => b[1] - a[1]);
    $('listaToques').replaceChildren(...(ordem.length ? ordem.map(([id, total]) => {
        const item = pagina.itens[id];
        const nome = item ? item.replace(/\*$/, '') : `${pagina.secoes[id] || id} (fora dos botões)`;
        let extra;
        if (item && item.endsWith('*')) {
            extra = el('span', 'Não é um botão: a pessoa pode ter esperado que fosse.');
            extra.className = 'alerta';
        }
        return linhaComBarra(nome, numero(total), porcento(total, ordem[0][1]), extra);
    }) : [el('li', 'Nenhum toque neste período.')]));

    try {
        await montarCopia(pagina.arquivo, tela, porZona, () => esteMapa === mapaAtual);
        if (esteMapa === mapaAtual) pintarCalor(toques, vistos, abertas);
    } catch (error) {
        console.error('Mapa:', error.message);
    }
}

// Copia a página para dentro do painel, sem scripts: serve só de fundo para o mapa.
async function montarCopia(arquivo, tela, porZona, aindaVale) {
    const resposta = await fetch(arquivo);
    if (!resposta.ok) throw new Error('Não foi possível abrir a página.');
    const doc = new DOMParser().parseFromString(await resposta.text(), 'text/html');
    doc.querySelectorAll('script').forEach((s) => s.remove());
    if (!aindaVale()) return;

    const largura = LARGURA_TELA[tela];
    const frame = $('mapaFrame');
    const palco = $('mapaPalco');
    const escala = Math.min(1, $('mapaJanela').clientWidth / largura);
    frame.style.width = `${largura}px`;
    frame.style.height = '600px';
    await new Promise((pronto) => {
        frame.addEventListener('load', pronto, { once: true });
        frame.srcdoc = `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
    });
    if (!aindaVale()) return;
    // Partes que só aparecem em certos casos (Google, planetas) são mostradas se alguém tocou nelas.
    porZona.forEach((total, zona) => {
        const oculto = elementoDaZona(zona)?.closest('[hidden]');
        if (oculto) oculto.hidden = false;
    });
    const altura = frame.contentDocument.documentElement.scrollHeight;
    frame.style.height = `${altura}px`;
    frame.style.transform = `scale(${escala})`;
    palco.style.width = `${largura * escala}px`;
    palco.style.height = `${altura * escala}px`;
}

function elementoDaZona(zona) {
    return $('mapaFrame').contentDocument.querySelector(`[data-mapa="${zona}"], [data-secao="${zona}"]`);
}

// Cor do calor: roxo (pouco) até amarelo claro (muito), igual à legenda.
const CORES_CALOR = [[91, 42, 134], [199, 62, 92], [245, 139, 46], [255, 243, 166]];
function corDoCalor(v) {
    const pos = v * (CORES_CALOR.length - 1);
    const i = Math.min(CORES_CALOR.length - 2, Math.floor(pos));
    return CORES_CALOR[i].map((c, k) => c + (CORES_CALOR[i + 1][k] - c) * (pos - i));
}

function pintarCalor(toques, vistos, abertas) {
    const { colunas, linhas, paginas } = dados.mapa;
    const palco = $('mapaPalco');
    const canvas = $('mapaCalor');
    const L = palco.clientWidth;
    const A = palco.clientHeight;
    const escala = L / $('mapaFrame').offsetWidth;
    canvas.width = L;
    canvas.height = A;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const lugar = (zona) => {
        const r = elementoDaZona(zona)?.getBoundingClientRect();
        return r && r.width ? { x: r.left * escala, y: r.top * escala, l: r.width * escala, a: r.height * escala } : null;
    };

    // 1. Manchas em preto: a transparência acumulada é a temperatura.
    const maior = Math.max(1, ...toques.map((p) => Number(p.total)));
    const raio = Math.max(14, 26 * escala);
    toques.forEach((p) => {
        const r = lugar(p.zona);
        if (!r) return;
        const x = r.x + ((p.x + 0.5) / colunas) * r.l;
        const y = r.y + ((p.y + 0.5) / linhas) * r.a;
        const mancha = g.createRadialGradient(x, y, 0, x, y, raio);
        mancha.addColorStop(0, `rgba(0,0,0,${0.25 + 0.75 * (p.total / maior)})`);
        mancha.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = mancha;
        g.fillRect(x - raio, y - raio, raio * 2, raio * 2);
    });

    // 2. Troca a transparência pela cor.
    if (toques.length) {
        const imagem = g.getImageData(0, 0, L, A);
        const px = imagem.data;
        for (let i = 0; i < px.length; i += 4) {
            if (!px[i + 3]) continue;
            const v = px[i + 3] / 255;
            [px[i], px[i + 1], px[i + 2]] = corDoCalor(v);
            px[i + 3] = Math.min(215, 90 + v * 150) * Math.min(1, v * 6);
        }
        g.putImageData(imagem, 0, 0);
    }

    // 3. Etiqueta de quantos viram cada parte.
    const { secoes } = paginas[$('mapaPagina').value];
    $('mapaPartes').replaceChildren(...Object.keys(secoes).map((id) => {
        const r = lugar(id);
        if (!r || !abertas) return '';
        const etiqueta = el('div', `${porcento(vistos[id] || 0, abertas)}% viram`);
        etiqueta.className = 'parte-vista';
        etiqueta.style.top = `${r.y + 4}px`;
        return etiqueta;
    }));
}

/* ---------------- CARREGAR ---------------- */

let pedidoAtual = 0;

async function carregar() {
    let periodo = document.querySelector('input[name="periodo"]:checked').value;
    $('outroDia').hidden = periodo !== 'dia';
    if (periodo === 'dia') {
        periodo = $('outroDia').value;
        if (!periodo) return; // espera a pessoa escolher a data
    }
    const estePedido = ++pedidoAtual;
    $('mensagem').textContent = 'Carregando...';
    try {
        const resposta = await Forja.api(`painel?periodo=${encodeURIComponent(periodo)}`);
        if (estePedido === pedidoAtual) mostrarPainel(resposta);
    } catch (error) {
        if (estePedido !== pedidoAtual) return;
        $('conteudo').hidden = true;
        $('mensagem').textContent = error.message;
    }
}

// O calendário vai até 90 dias atrás, que é o que o servidor aceita.
const diaBrasilia = (atras) => new Date(Date.now() - atras * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: FUSO });
$('outroDia').max = diaBrasilia(0);
$('outroDia').min = diaBrasilia(89);
$('outroDia').value = diaBrasilia(2);

document.querySelectorAll('input[name="periodo"]').forEach((r) => r.addEventListener('change', carregar));
$('outroDia').addEventListener('change', carregar);
$('mapaPagina').addEventListener('change', mostrarMapa);
$('mapaTela').addEventListener('change', mostrarMapa);
let esperaLargura;
let larguraAnterior = window.innerWidth;
window.addEventListener('resize', () => {
    desenharGrafico();
    if (window.innerWidth === larguraAnterior) return; // no celular, rolar muda só a altura
    larguraAnterior = window.innerWidth;
    clearTimeout(esperaLargura);
    esperaLargura = setTimeout(() => { if (dados) mostrarMapa(); }, 200);
});
carregar();
