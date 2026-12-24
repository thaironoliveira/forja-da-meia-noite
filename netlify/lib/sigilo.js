// Gera o sigilo como SVG no servidor. Fica aqui, e não no navegador,
// para que o resultado Premium só saia depois de o crédito ser descontado.

const { KAMEAS } = require('./kameas');

// Cores que a pessoa pode escolher (só estas, para nada estranho entrar no SVG).
const CORES = {
    dourado: '#D4AF37',
    prata: '#C9CED6',
    vermelho: '#C0282D',
    branco: '#F5F1E6',
    preto: '#141414'
};
const FUNDOS = ['transparente', 'escuro', 'claro'];
const COR_FUNDO = { escuro: '#0A0A0C', claro: '#F7F3EA' };
const TAMANHO = 300;
const MAX_TEXTO = 200;

const MAPA_LETRAS = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9,
    J: 1, K: 2, L: 3, M: 4, N: 5, O: 6, P: 7, Q: 8, R: 9,
    S: 1, T: 2, U: 3, V: 4, W: 5, X: 6, Y: 7, Z: 8
};

const PONTOS_TABELA = {
    1: { x: 150, y: 250 }, 2: { x: 250, y: 50 }, 3: { x: 50, y: 150 },
    4: { x: 50, y: 50 }, 5: { x: 150, y: 150 }, 6: { x: 250, y: 250 },
    7: { x: 250, y: 150 }, 8: { x: 50, y: 250 }, 9: { x: 150, y: 50 }
};

const CENTRO = 150;
const ORDEM_RODA = [4, 7, 3, 5, 8, 2, 6, 9, 1];
const ANGULO_FATIA = 40;
const PONTOS_RODA = {};
const NUMEROS_RODA = {};
ORDEM_RODA.forEach((numero, i) => {
    const angulo = (i * ANGULO_FATIA - 90) * (Math.PI / 180);
    PONTOS_RODA[numero] = { x: CENTRO + 75 * Math.cos(angulo), y: CENTRO + 75 * Math.sin(angulo) };
    NUMEROS_RODA[numero] = { x: CENTRO + 112 * Math.cos(angulo), y: CENTRO + 112 * Math.sin(angulo) };
});

const METODOS = ['tabela', 'roda', 'planetaria'];
const PLANETAS = Object.keys(KAMEAS);

// Quadrado planetário: a área do quadrado e o centro de cada casa.
const KAMEA_X0 = 30;
const KAMEA_Y0 = 45;
const KAMEA_LADO = 240;

function pontosKamea(planeta) {
    const q = KAMEAS[planeta].quadrado;
    const n = q.length;
    const casa = KAMEA_LADO / n;
    const pontos = {};
    q.forEach((linha, i) => linha.forEach((valor, j) => {
        pontos[valor] = { x: KAMEA_X0 + casa * (j + 0.5), y: KAMEA_Y0 + casa * (i + 0.5) };
    }));
    return { pontos, n, casa };
}

// Letra -> valor (A=1 ... Z=26). Se passar do maior número do quadrado,
// soma os dígitos até caber (ex.: Q=17 no quadrado de Júpiter vira 1+7=8).
function valorNoQuadrado(letra, maximo) {
    let v = letra.charCodeAt(0) - 64;
    while (v > maximo) {
        v = String(v).split('').reduce((a, d) => a + Number(d), 0);
    }
    return v;
}

// Texto -> letras consoantes únicas -> números de 1 a 9.
function processarTexto(texto) {
    const soLetras = String(texto || '')
        .slice(0, MAX_TEXTO)
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z]/g, '');
    const letras = [...new Set(soLetras.replace(/[AEIOU]/g, ''))].join('');
    const numeros = [...letras].map((l) => MAPA_LETRAS[l]).filter(Boolean);
    return { letras, numeros };
}

const n = (v) => Number(v.toFixed(2));

function fundoTabela(cor) {
    const linhas = [100, 200].map((p) =>
        `<line x1="${p}" y1="0" x2="${p}" y2="300"/><line x1="0" y1="${p}" x2="300" y2="${p}"/>`
    ).join('');
    const numeros = Object.entries(PONTOS_TABELA).map(([num, p]) =>
        `<text x="${p.x}" y="${p.y}">${num}</text>`
    ).join('');
    return `<g stroke="#333" stroke-width="1">${linhas}</g>` +
        `<g fill="${cor}" fill-opacity="0.3" font-family="Arial, sans-serif" font-weight="bold" font-size="20" text-anchor="middle" dominant-baseline="central">${numeros}</g>`;
}

function fundoRoda(cor) {
    const raios = [];
    for (let i = 0; i < 9; i++) {
        const a = (i * ANGULO_FATIA - 90 - ANGULO_FATIA / 2) * (Math.PI / 180);
        raios.push(`<line x1="${n(CENTRO + 90 * Math.cos(a))}" y1="${n(CENTRO + 90 * Math.sin(a))}" x2="${n(CENTRO + 135 * Math.cos(a))}" y2="${n(CENTRO + 135 * Math.sin(a))}"/>`);
    }
    const numeros = Object.entries(NUMEROS_RODA).map(([num, p]) =>
        `<text x="${n(p.x)}" y="${n(p.y)}">${num}</text>`
    ).join('');
    return `<g fill="none" stroke="${cor}">` +
        `<circle cx="${CENTRO}" cy="${CENTRO}" r="90" stroke-width="2"/>` +
        `<circle cx="${CENTRO}" cy="${CENTRO}" r="135" stroke-width="2"/>` +
        `<g stroke-width="1">${raios.join('')}</g></g>` +
        `<g fill="${cor}" font-family="Arial, sans-serif" font-weight="bold" font-size="24" text-anchor="middle" dominant-baseline="central">${numeros}</g>`;
}

function fundoKamea(planeta, cor) {
    const { n: ordem, casa } = pontosKamea(planeta);
    const k = KAMEAS[planeta];
    const linhas = [];
    for (let i = 0; i <= ordem; i++) {
        const p = n(KAMEA_X0 + casa * i);
        const q = n(KAMEA_Y0 + casa * i);
        linhas.push(`<line x1="${p}" y1="${KAMEA_Y0}" x2="${p}" y2="${KAMEA_Y0 + KAMEA_LADO}"/>`);
        linhas.push(`<line x1="${KAMEA_X0}" y1="${q}" x2="${KAMEA_X0 + KAMEA_LADO}" y2="${q}"/>`);
    }
    const tamanhoFonte = Math.max(9, Math.round(casa * 0.38));
    const numeros = [];
    k.quadrado.forEach((linha, i) => linha.forEach((valor, j) => {
        numeros.push(`<text x="${n(KAMEA_X0 + casa * (j + 0.5))}" y="${n(KAMEA_Y0 + casa * (i + 0.5))}">${valor}</text>`);
    }));
    return `<text x="150" y="24" fill="${cor}" font-family="Georgia, serif" font-size="20" text-anchor="middle" dominant-baseline="central">${k.simbolo}</text>` +
        `<g stroke="#3a3220" stroke-width="1">${linhas.join('')}</g>` +
        `<g fill="${cor}" fill-opacity="0.28" font-family="Georgia, serif" font-size="${tamanhoFonte}" text-anchor="middle" dominant-baseline="central">${numeros.join('')}</g>`;
}

function caminho(numeros, pontos) {
    const partes = [];
    for (let i = 1; i < numeros.length; i++) {
        const a = pontos[numeros[i - 1]];
        const b = pontos[numeros[i]];
        partes.push(`M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`);
    }
    const fim = pontos[numeros[numeros.length - 1]];
    partes.push(`M${n(fim.x)} ${n(fim.y)}l8 8`); // traço final
    return partes.join('');
}

// Prévia: um caminho sorteado, que não usa nada do texto da pessoa (nem o tamanho).
// Mesmo desfazendo o desfoque ou juntando muitas prévias, não se chega ao sigilo verdadeiro.
function caminhoSorteado(pontos) {
    const casas = Object.keys(pontos);
    const quantos = 5 + Math.floor(Math.random() * 4);
    const sorteados = [];
    while (sorteados.length < quantos) {
        const [casa] = casas.splice(Math.floor(Math.random() * casas.length), 1);
        sorteados.push(casa);
    }
    return sorteados;
}

function marcaDagua() {
    const linhas = [70, 150, 230].map((y) =>
        `<text x="150" y="${y}">FORJA DA MEIA NOITE</text>`
    ).join('');
    return `<g fill="#FFFFFF" fill-opacity="0.22" font-family="Georgia, serif" font-weight="bold" font-size="17" letter-spacing="2" text-anchor="middle" dominant-baseline="central" transform="rotate(-30 150 150)">${linhas}</g>`;
}

// opcoes: { planeta, previa }
function gerarSvg(texto, metodo, opcoes = {}) {
    if (!METODOS.includes(metodo)) throw new Error('metodo invalido');
    const { previa = false } = opcoes;
    const nomeCor = opcoes.cor || 'dourado';
    const fundoEscolhido = opcoes.fundo || 'transparente';
    if (!Object.prototype.hasOwnProperty.call(CORES, nomeCor)) throw new Error('cor invalida');
    if (!FUNDOS.includes(fundoEscolhido)) throw new Error('fundo invalido');
    const cor = CORES[nomeCor];

    let letras;
    let numeros;
    let pontos;
    let fundo;

    if (metodo === 'planetaria') {
        const planeta = opcoes.planeta;
        if (!PLANETAS.includes(planeta)) throw new Error('planeta invalido');
        const kamea = pontosKamea(planeta);
        letras = processarTexto(texto).letras;
        numeros = [...letras].map((l) => valorNoQuadrado(l, kamea.n * kamea.n));
        pontos = kamea.pontos;
        fundo = fundoKamea(planeta, cor);
    } else {
        ({ letras, numeros } = processarTexto(texto));
        pontos = metodo === 'roda' ? PONTOS_RODA : PONTOS_TABELA;
        fundo = metodo === 'roda' ? fundoRoda(cor) : fundoTabela(cor);
    }

    const tracado = previa && numeros.length ? caminhoSorteado(pontos) : numeros;

    let traco = '';
    if (tracado.length) {
        const inicio = pontos[tracado[0]];
        const d = caminho(tracado, pontos);
        const circulo = `<circle cx="${n(inicio.x)}" cy="${n(inicio.y)}" r="5"/>`;
        traco =
            `<g fill="none" stroke="${cor}" stroke-opacity="0.3" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${circulo}<path d="${d}"/></g>` +
            `<g fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${circulo}<path d="${d}"/></g>`;
    }

    if (previa) {
        // O traço borra bem mais que o fundo: dá para ver o estilo, não o desenho.
        fundo = `<g filter="url(#borrar)">${fundo}</g>`;
        traco = `<g filter="url(#borrarTraco)">${traco}</g>`;
    }

    let corpo = fundo + traco;
    if (fundoEscolhido !== 'transparente') {
        corpo = `<rect width="${TAMANHO}" height="${TAMANHO}" fill="${COR_FUNDO[fundoEscolhido]}"/>` + corpo;
    }
    if (previa) {
        corpo = `<defs><filter id="borrar"><feGaussianBlur stdDeviation="4"/></filter>` +
            `<filter id="borrarTraco" filterUnits="userSpaceOnUse" x="0" y="0" width="${TAMANHO}" height="${TAMANHO}">` +
            `<feGaussianBlur stdDeviation="11"/></filter></defs>${corpo}${marcaDagua()}`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TAMANHO}" height="${TAMANHO}" viewBox="0 0 ${TAMANHO} ${TAMANHO}">${corpo}</svg>`;
    return { svg, letras, numeros };
}

module.exports = { gerarSvg, processarTexto, valorNoQuadrado, METODOS, PLANETAS, CORES, FUNDOS, MAX_TEXTO };
