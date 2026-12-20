// Gera o sigilo como SVG no servidor. Fica aqui, e não no navegador,
// para que o resultado Premium só saia depois de o crédito ser descontado.

const DOURADO = '#D4AF37';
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

const METODOS = ['tabela', 'roda'];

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

function fundoTabela() {
    const linhas = [100, 200].map((p) =>
        `<line x1="${p}" y1="0" x2="${p}" y2="300"/><line x1="0" y1="${p}" x2="300" y2="${p}"/>`
    ).join('');
    const numeros = Object.entries(PONTOS_TABELA).map(([num, p]) =>
        `<text x="${p.x}" y="${p.y}">${num}</text>`
    ).join('');
    return `<g stroke="#333" stroke-width="1">${linhas}</g>` +
        `<g fill="${DOURADO}" fill-opacity="0.3" font-family="Arial, sans-serif" font-weight="bold" font-size="20" text-anchor="middle" dominant-baseline="central">${numeros}</g>`;
}

function fundoRoda() {
    const raios = [];
    for (let i = 0; i < 9; i++) {
        const a = (i * ANGULO_FATIA - 90 - ANGULO_FATIA / 2) * (Math.PI / 180);
        raios.push(`<line x1="${n(CENTRO + 90 * Math.cos(a))}" y1="${n(CENTRO + 90 * Math.sin(a))}" x2="${n(CENTRO + 135 * Math.cos(a))}" y2="${n(CENTRO + 135 * Math.sin(a))}"/>`);
    }
    const numeros = Object.entries(NUMEROS_RODA).map(([num, p]) =>
        `<text x="${n(p.x)}" y="${n(p.y)}">${num}</text>`
    ).join('');
    return `<g fill="none" stroke="${DOURADO}">` +
        `<circle cx="${CENTRO}" cy="${CENTRO}" r="90" stroke-width="2"/>` +
        `<circle cx="${CENTRO}" cy="${CENTRO}" r="135" stroke-width="2"/>` +
        `<g stroke-width="1">${raios.join('')}</g></g>` +
        `<g fill="${DOURADO}" font-family="Arial, sans-serif" font-weight="bold" font-size="24" text-anchor="middle" dominant-baseline="central">${numeros}</g>`;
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

function gerarSvg(texto, metodo) {
    if (!METODOS.includes(metodo)) throw new Error('metodo invalido');
    const { letras, numeros } = processarTexto(texto);
    const pontos = metodo === 'roda' ? PONTOS_RODA : PONTOS_TABELA;
    const fundo = metodo === 'roda' ? fundoRoda() : fundoTabela();

    let traco = '';
    if (numeros.length) {
        const inicio = pontos[numeros[0]];
        const d = caminho(numeros, pontos);
        const circulo = `<circle cx="${n(inicio.x)}" cy="${n(inicio.y)}" r="5"/>`;
        traco =
            `<g fill="none" stroke="${DOURADO}" stroke-opacity="0.3" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${circulo}<path d="${d}"/></g>` +
            `<g fill="none" stroke="${DOURADO}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${circulo}<path d="${d}"/></g>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TAMANHO}" height="${TAMANHO}" viewBox="0 0 ${TAMANHO} ${TAMANHO}">${fundo}${traco}</svg>`;
    return { svg, letras, numeros };
}

module.exports = { gerarSvg, processarTexto, METODOS, MAX_TEXTO };
