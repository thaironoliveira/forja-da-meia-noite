// Testa netlify/lib/supabase.js de verdade, com o cliente do Supabase simulado.
// A tabela falsa aplica as mesmas regras do banco (WhatsApp único, e-mail único).
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'service';

let linhas = [];
let respostaAuth = null;

function tabela() {
    const filtros = [];
    let acao = 'select';
    let valores = null;
    const q = {
        select: () => q,
        update: (v) => { acao = 'update'; valores = v; return q; },
        insert: (v) => { acao = 'insert'; valores = v; return q; },
        eq: (c, v) => { filtros.push((l) => l[c] === v); return q; },
        is: (c, v) => { filtros.push((l) => (l[c] ?? null) === v); return q; },
        ilike: (c, v) => {
            const literal = v.replace(/\\(.)/g, '$1').toLowerCase();
            filtros.push((l) => l[c].toLowerCase() === literal);
            return q;
        },
        maybeSingle: async () => executar(),
        single: async () => executar()
    };
    function executar() {
        if (acao === 'insert') {
            const repetido = linhas.some((l) => (valores.whatsapp && l.whatsapp === valores.whatsapp) || l.email === valores.email);
            if (repetido) return { data: null, error: { code: '23505', message: 'duplicado' } };
            const nova = { id: linhas.length + 1, creditos: 0, is_admin: false, ...valores };
            linhas.push(nova);
            return { data: nova, error: null };
        }
        const achada = linhas.find((l) => filtros.every((f) => f(l))) || null;
        if (acao === 'update' && achada) Object.assign(achada, valores);
        return { data: achada, error: null };
    }
    return q;
}

const caminho = require.resolve('@supabase/supabase-js');
require.cache[caminho] = {
    id: caminho, filename: caminho, loaded: true,
    exports: { createClient: () => ({ from: tabela, auth: { getUser: async () => respostaAuth } }) }
};
const { usuarioDoToken, perfilDoUsuario } = require('../netlify/lib/supabase');

const token = (metodo) => `x.${Buffer.from(JSON.stringify({ amr: [{ method: metodo }] })).toString('base64url')}.y`;
const pedido = (t) => ({ headers: { authorization: `Bearer ${t}` } });
const USUARIO = { id: 'u1', email: 'Nova@Exemplo.com', email_confirmed_at: '2026-12-23', user_metadata: { full_name: 'Nova Pessoa' } };

test('login por link e por Google são aceitos; sessão com senha não', async () => {
    respostaAuth = { data: { user: USUARIO }, error: null };
    assert.ok(await usuarioDoToken(pedido(token('otp'))));
    assert.ok(await usuarioDoToken(pedido(token('oauth'))));
    assert.strictEqual(await usuarioDoToken(pedido(token('password'))), null);
});

test('e-mail não confirmado e token inválido não entram; falha do serviço vira erro', async () => {
    respostaAuth = { data: { user: { ...USUARIO, email_confirmed_at: null } }, error: null };
    assert.strictEqual(await usuarioDoToken(pedido(token('otp'))), null);
    respostaAuth = { data: null, error: { status: 403, message: 'bad jwt' } };
    assert.strictEqual(await usuarioDoToken(pedido(token('otp'))), null);
    respostaAuth = { data: null, error: { status: 503, message: 'fora do ar' } };
    await assert.rejects(usuarioDoToken(pedido(token('otp'))));
});

test('conta nova pelo Google, sem WhatsApp, ganha perfil com o nome do Google', async () => {
    linhas = [];
    const p = await perfilDoUsuario(USUARIO);
    assert.strictEqual(p.email, 'nova@exemplo.com');
    assert.strictEqual(p.nome, 'Nova Pessoa');
    assert.strictEqual(p.whatsapp, null);
    assert.strictEqual((await perfilDoUsuario(USUARIO)).id, p.id);
    assert.strictEqual(linhas.length, 1);
});

test('conta antiga com o mesmo e-mail é ligada e mantém os créditos', async () => {
    linhas = [{ id: 9, email: 'nova@exemplo.com', creditos: 3, is_admin: false, auth_user_id: null }];
    const p = await perfilDoUsuario(USUARIO);
    assert.strictEqual(p.id, 9);
    assert.strictEqual(p.creditos, 3);
});

test('WhatsApp já usado em outra conta não impede o cadastro', async () => {
    linhas = [{ id: 1, email: 'outra@exemplo.com', whatsapp: '119', creditos: 0, auth_user_id: 'u0' }];
    const p = await perfilDoUsuario({ ...USUARIO, user_metadata: { nome: 'Ana', whatsapp: '119' } });
    assert.strictEqual(p.whatsapp, null);
});
