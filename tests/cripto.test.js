// Criptografia dos dados e a função que alcança as linhas antigas.
// O supabase-js é o verdadeiro; só a rede é simulada, para conferir os pedidos reais.
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'service';
process.env.CHAVE_DADOS = Buffer.alloc(32, 7).toString('base64');

const { cifrar, decifrar, impressaoDoSigilo } = require('../netlify/lib/cripto');

test('cifra e decifra, com acento e emoji, e nunca repete o resultado', () => {
    const a = cifrar('Proteção 🔥', 'sigilos.texto', 'u1');
    assert.notStrictEqual(a, cifrar('Proteção 🔥', 'sigilos.texto', 'u1'));
    assert.strictEqual(decifrar(a, 'sigilos.texto', 'u1'), 'Proteção 🔥');
    assert.strictEqual(cifrar(null, 'usuarios.nome', 'u1'), null);
    assert.strictEqual(decifrar('texto antigo', 'sigilos.texto', 'u1'), 'texto antigo');
});

test('não abre com outro dono, outro campo, outra chave ou conteúdo alterado', () => {
    const a = cifrar('segredo', 'sigilos.texto', 'u1');
    assert.throws(() => decifrar(a, 'sigilos.texto', 'u2'));
    assert.throws(() => decifrar(a, 'sigilos.svg', 'u1'));
    assert.throws(() => decifrar(a.slice(0, -4) + 'AAAA', 'sigilos.texto', 'u1'));
    const chave = process.env.CHAVE_DADOS;
    process.env.CHAVE_DADOS = Buffer.alloc(32, 8).toString('base64');
    assert.throws(() => decifrar(a, 'sigilos.texto', 'u1'));
    process.env.CHAVE_DADOS = 'curta';
    assert.throws(() => cifrar('x', 'sigilos.texto', 'u1'), /CHAVE_DADOS/);
    process.env.CHAVE_DADOS = chave;
});

const DONO = '11111111-1111-4111-8111-111111111111';

test('cifrar-antigos criptografa as linhas antigas e limpa o login', async () => {
    const gravados = [];
    const originalFetch = global.fetch;
    global.fetch = async (url, opcoes = {}) => {
        const u = new URL(String(url));
        const metodo = opcoes.method || 'GET';
        const responder = (corpo) => new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
        if (metodo !== 'GET') {
            gravados.push({ caminho: u.pathname, filtro: u.searchParams.get('id'), corpo: JSON.parse(opcoes.body || '{}') });
            return u.pathname.includes('/rpc/') ? responder(1) : new Response(null, { status: 204 });
        }
        if (u.pathname.endsWith('/sigilos')) {
            assert.strictEqual(u.searchParams.get('texto'), 'not.like.fj1:%');
            return responder([{ id: 5, auth_user_id: DONO, texto: 'Maria', svg: '<svg/>' }]);
        }
        if (u.searchParams.get('nome')) return responder([{ id: 1, auth_user_id: DONO, nome: 'Ana' }]);
        return responder([]);
    };
    try {
        const r = await require('../netlify/functions/cifrar-antigos').handler();
        assert.strictEqual(r.statusCode, 200);
    } finally {
        global.fetch = originalFetch;
    }
    const [sigilo, nome, login] = gravados;
    assert.strictEqual(gravados.length, 3);
    assert.strictEqual(sigilo.filtro, 'eq.5');
    assert.strictEqual(decifrar(sigilo.corpo.texto, 'sigilos.texto', DONO), 'Maria');
    assert.strictEqual(decifrar(sigilo.corpo.svg, 'sigilos.svg', DONO), '<svg/>');
    assert.strictEqual(sigilo.corpo.impressao, impressaoDoSigilo(DONO, 'Maria', '<svg/>'));
    assert.strictEqual(decifrar(nome.corpo.nome, 'usuarios.nome', DONO), 'Ana');
    assert.ok(login.caminho.endsWith('/rpc/limpar_dados_do_login'));
});
