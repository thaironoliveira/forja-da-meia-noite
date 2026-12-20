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
