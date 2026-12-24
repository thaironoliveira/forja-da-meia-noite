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
    const soma = (campo) => p.dias.reduce((t, d) => t + Number(d[campo]), 0);
    ultimosDias = p.dias;

    $('visitasHoje').textContent = numero(p.dias[p.dias.length - 1].visitas);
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
}

let pedidoAtual = 0;

async function carregar() {
    const dias = document.querySelector('input[name="dias"]:checked').value;
    const estePedido = ++pedidoAtual;
    $('mensagem').textContent = 'Carregando...';
    try {
        const dados = await Forja.api(`painel?dias=${dias}`);
        if (estePedido === pedidoAtual) mostrarPainel(dados);
    } catch (error) {
        if (estePedido !== pedidoAtual) return;
        $('conteudo').hidden = true;
        $('mensagem').textContent = error.message;
    }
}

document.querySelectorAll('input[name="dias"]').forEach((r) => r.addEventListener('change', carregar));
window.addEventListener('resize', desenharGrafico);
carregar();
