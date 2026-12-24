const test = require('node:test');
const assert = require('node:assert');
const { gerarSvg, processarTexto } = require('../netlify/lib/sigilo');

test('processa texto: tira acento, vogais e letras repetidas', () => {
    const r = processarTexto('Maria Padilha me dê proteção');
    assert.strictEqual(r.letras, 'MRPDLHTC');
    assert.deepStrictEqual(r.numeros, [4, 9, 7, 4, 3, 8, 2, 3]);
});

test('gera SVG válido para roda e tabela', () => {
    for (const metodo of ['roda', 'tabela']) {
        const { svg, numeros } = gerarSvg('Exu Tranca Rua', metodo);
        assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
        assert.ok(svg.endsWith('</svg>'));
        assert.ok(numeros.length > 0);
        assert.ok(svg.includes('<path d="M'));
    }
});

test('traço final usa x e y certos (bug antigo x+8, x+8)', () => {
    const { svg } = gerarSvg('B', 'tabela'); // B = 2 -> ponto (250, 50)
    assert.ok(svg.includes('M250 50l8 8'));
});

test('texto do usuário nunca entra no SVG', () => {
    const { svg } = gerarSvg('<script>alert(1)</script>', 'roda');
    assert.ok(!svg.includes('script'));
});

test('método desconhecido é recusado', () => {
    assert.throws(() => gerarSvg('abc', 'outro'));
});

const { KAMEAS } = require('../netlify/lib/kameas');
const { valorNoQuadrado } = require('../netlify/lib/sigilo');

test('todos os quadrados planetários são mágicos e completos', () => {
    for (const [nome, k] of Object.entries(KAMEAS)) {
        const q = k.quadrado;
        const n = q.length;
        const soma = (n * (n * n + 1)) / 2;
        assert.ok(q.every((linha) => linha.reduce((a, b) => a + b) === soma), nome);
        for (let c = 0; c < n; c++) assert.strictEqual(q.reduce((a, l) => a + l[c], 0), soma, nome);
        assert.strictEqual(q.reduce((a, l, i) => a + l[i], 0), soma, nome);
        assert.strictEqual(q.reduce((a, l, i) => a + l[n - 1 - i], 0), soma, nome);
        assert.strictEqual(new Set(q.flat()).size, n * n, nome);
    }
});

test('letra vira valor que cabe no quadrado', () => {
    assert.strictEqual(valorNoQuadrado('A', 16), 1);
    assert.strictEqual(valorNoQuadrado('P', 16), 16);
    assert.strictEqual(valorNoQuadrado('Q', 16), 8); // 17 -> 1+7
    assert.strictEqual(valorNoQuadrado('Z', 49), 26);
});

test('sigilo planetário gera SVG com o símbolo do planeta', () => {
    for (const planeta of Object.keys(KAMEAS)) {
        const { svg, numeros } = gerarSvg('Maria Padilha', 'planetaria', { planeta });
        assert.ok(svg.includes(KAMEAS[planeta].simbolo));
        assert.ok(numeros.length > 0);
    }
    assert.throws(() => gerarSvg('abc', 'planetaria', { planeta: 'plutao' }));
});

test('prévia é borrada, tem marca d\'água e não traz o traço verdadeiro', () => {
    const real = gerarSvg('Maria Padilha', 'planetaria', { planeta: 'venus' }).svg;
    const previa = gerarSvg('Maria Padilha', 'planetaria', { planeta: 'venus', previa: true }).svg;
    const caminhoReal = real.match(/<path d="([^"]+)"/)[1];
    assert.ok(previa.includes('feGaussianBlur'));
    assert.ok(previa.includes('FORJA DA MEIA NOITE'));
    assert.ok(!previa.includes(caminhoReal));
});


test('cor e fundo mudam o SVG; valores fora da lista dão erro', () => {
    const { svg } = gerarSvg('Maria', 'roda', { cor: 'vermelho', fundo: 'claro' });
    assert.ok(svg.includes('#C0282D'));
    assert.ok(svg.includes('<rect width="300" height="300" fill="#F7F3EA"/>'));
    assert.ok(!gerarSvg('Maria', 'roda').svg.includes('<rect'));
    assert.throws(() => gerarSvg('Maria', 'roda', { cor: 'rosa' }));
    assert.throws(() => gerarSvg('Maria', 'roda', { fundo: 'xadrez' }));
});

test('prévia: o traço borra mais que o fundo', () => {
    const { svg } = gerarSvg('Maria Padilha', 'roda', { previa: true });
    assert.match(svg, /id="borrarTraco"[^>]*><feGaussianBlur stdDeviation="11"/);
    assert.match(svg, /<g filter="url\(#borrarTraco\)"><g fill="none" stroke=/);
});

test('prévia: o desenho é sorteado e não depende do texto', () => {
    const sorteioReal = Math.random;
    const comSorteioFixo = (texto) => {
        let i = 0;
        Math.random = () => ((++i * 37) % 100) / 100;
        try {
            return gerarSvg(texto, 'roda', { previa: true }).svg;
        } finally {
            Math.random = sorteioReal;
        }
    };
    assert.strictEqual(comSorteioFixo('Maria Padilha'), comSorteioFixo('Zé'));
    const varias = new Set(Array.from({ length: 10 }, () => gerarSvg('Maria', 'roda', { previa: true }).svg));
    assert.ok(varias.size > 1);
});
