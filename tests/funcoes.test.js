// Testa as funções do Netlify com Supabase e Mercado Pago simulados.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'service';
process.env.MERCADO_PAGO_ACCESS_TOKEN = 'mp';
process.env.MERCADO_PAGO_WEBHOOK_SECRET = 'segredo';
process.env.CHAVE_DADOS = Buffer.alloc(32, 7).toString('base64');
process.env.URL = 'https://forja.example';

// ---- Supabase falso ----
const db = { perfil: null, saldo: 0, rpcs: [], historico: [], apagados: [], authApagados: [] };

// Imita o encadeamento do supabase-js o suficiente para estas funções.
function consulta(tabela) {
    const filtros = {};
    const q = {
        select: () => q,
        delete: () => { q.apagar = true; return q; },
        eq: (campo, valor) => { filtros[campo] = valor; return q; },
        or: () => q,
        order: () => q,
        limit: async () => ({
            data: db.historico.filter((h) => h.auth_user_id === filtros.auth_user_id),
            error: null
        }),
        then: (resolve) => {
            if (q.apagar) db.apagados.push({ tabela, ...filtros });
            resolve({ error: null });
        }
    };
    return q;
}
const libSupabase = require.resolve('../netlify/lib/supabase');
require.cache[libSupabase] = {
    id: libSupabase, filename: libSupabase, loaded: true,
    exports: {
        supabaseAdmin: () => ({
            from: consulta,
            auth: { admin: { deleteUser: async (id) => { db.authApagados.push(id); return { error: null }; } } },
            rpc: async (nome, args) => {
                db.rpcs.push({ nome, args });
                // Mesmas regras da função do banco (testada em tests/banco.sh).
                if (nome === 'cobrar_sigilo') {
                    if (db.falhaCobranca) return { data: null, error: { message: 'fora do ar' } };
                    const ilimitado = db.perfil.is_admin || db.perfil.creditos >= 999999;
                    const situacao = db.historico.some((h) => h.auth_user_id === args.p_auth_user_id && h.impressao === args.p_impressao)
                        ? 'repetido' : (!ilimitado && db.saldo <= 0 ? 'sem_credito' : 'novo');
                    if (situacao === 'novo') {
                        if (!ilimitado) db.saldo -= 1;
                        db.historico.push({
                            auth_user_id: args.p_auth_user_id, impressao: args.p_impressao, metodo: args.p_metodo,
                            planeta: args.p_planeta, cor: args.p_cor, texto: args.p_texto, svg: args.p_svg
                        });
                    }
                    return { data: { situacao, creditos: db.saldo }, error: null };
                }
                if (nome === 'painel_do_dono') return { data: { dias: [], contas: [] }, error: null };
                if (nome === 'mapa_do_site') return { data: { medindo_desde: null, etapas: {}, mapa: [] }, error: null };
                return { data: true, error: null };
            }
        }),
        usuarioDoToken: async (event) =>
            event.headers.authorization === 'Bearer valido' ? { id: 'uuid-1', email: 'a@b.com' } : null,
        perfilDoUsuario: async () => db.perfil,
        ehPremium: (p) => Boolean(p.is_admin) || p.creditos >= 999999
    }
};

// ---- Mercado Pago falso (mantém o validador de assinatura real) ----
const mpReal = require('mercadopago');
const mpPath = require.resolve('mercadopago');
let pagamentoFalso = null;
require.cache[mpPath].exports = {
    ...mpReal,
    MercadoPagoConfig: function () {},
    Payment: function () { this.get = async () => pagamentoFalso; },
    Preference: function () { this.create = async () => ({ init_point: 'https://mp.example/pagar' }); }
};

const fn = (nome) => require(path.join('..', 'netlify', 'functions', nome)).handler;

function evento({ method = 'POST', token, body, headers = {}, query = {} } = {}) {
    return {
        httpMethod: method,
        headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
        queryStringParameters: query,
        body: body === undefined ? undefined : JSON.stringify(body)
    };
}

test('gerar-sigilo: sem login dá 401', async () => {
    const r = await fn('gerar-sigilo')(evento({ body: { texto: 'abc', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 401);
});

test('gerar-sigilo: sem crédito dá 402 e não entrega o desenho', async () => {
    db.perfil = { creditos: 0, is_admin: false }; db.saldo = 0;
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 402);
    assert.ok(!r.body.includes('<svg'));
});

test('gerar-sigilo: com crédito desconta 1 e entrega o SVG', async () => {
    db.perfil = { creditos: 2, is_admin: false }; db.saldo = 2;
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 200);
    const corpo = JSON.parse(r.body);
    assert.strictEqual(corpo.creditos, 1);
    assert.ok(corpo.svg.startsWith('<svg'));
});

test('gerar-sigilo: admin não gasta crédito', async () => {
    db.perfil = { creditos: 0, is_admin: true }; db.saldo = 0; db.historico = [];
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.saldo, 0);
    assert.strictEqual(JSON.parse(r.body).creditos, null);
});

test('gerar-sigilo: texto sem consoante é recusado antes de cobrar', async () => {
    db.perfil = { creditos: 2, is_admin: false }; db.saldo = 2; db.rpcs = [];
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'aei', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 400);
    assert.strictEqual(db.rpcs.length, 0);
});

test('criar-pagamento: plano inexistente ou "__proto__" é recusado', async () => {
    for (const planoId of ['plano_9', '__proto__', 'constructor']) {
        const r = await fn('criar-pagamento')(evento({ token: 'valido', body: { planoId } }));
        assert.strictEqual(r.statusCode, 404, planoId);
    }
});

test('criar-pagamento: logado recebe o link', async () => {
    db.perfil = { creditos: 0, is_admin: false };
    const r = await fn('criar-pagamento')(evento({ token: 'valido', body: { planoId: 'plano_1' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(JSON.parse(r.body).link_pagamento, 'https://mp.example/pagar');
});

function assinar(dataId, requestId, ts, segredo = 'segredo') {
    const manifesto = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const hash = crypto.createHmac('sha256', segredo).update(manifesto).digest('hex');
    return `ts=${ts},v1=${hash}`;
}

function webhook(dataId, assinatura) {
    return evento({
        body: { type: 'payment', data: { id: dataId } },
        query: { type: 'payment', 'data.id': dataId },
        headers: { 'x-signature': assinatura, 'x-request-id': 'req-1' }
    });
}

test('webhook: assinatura que não confere não credita aviso falso (a API é quem decide)', async () => {
    db.rpcs = [];
    // Aviso falso: o pagamento consultado na API não está aprovado.
    pagamentoFalso = { id: 123, status: 'pending', external_reference: 'uuid-1|plano_2', transaction_amount: 14, currency_id: 'BRL' };
    const ts = String(Date.now());
    const r = await fn('processar-pagamento')(webhook('123', assinar('123', 'req-1', ts, 'errado')));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs.length, 0);
});

test('webhook: pagamento aprovado credita mesmo se a assinatura não conferir', async () => {
    db.rpcs = [];
    pagamentoFalso = { id: 125, status: 'approved', external_reference: 'uuid-1|plano_1', transaction_amount: 7, currency_id: 'BRL' };
    const ts = String(Date.now());
    const r = await fn('processar-pagamento')(webhook('125', assinar('125', 'req-1', ts, 'errado')));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs[0].args.p_payment_id, '125');
});

test('webhook: formato antigo ?id=&topic=payment também credita', async () => {
    db.rpcs = [];
    pagamentoFalso = { id: 126, status: 'approved', external_reference: 'uuid-1|plano_1', transaction_amount: 7, currency_id: 'BRL' };
    const r = await fn('processar-pagamento')(evento({ query: { id: '126', topic: 'payment' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs[0].args.p_payment_id, '126');
});

test('webhook: merchant_order e id que não é número são ignorados', async () => {
    db.rpcs = [];
    let r = await fn('processar-pagamento')(evento({ query: { id: '9', topic: 'merchant_order' } }));
    assert.strictEqual(r.statusCode, 200);
    r = await fn('processar-pagamento')(evento({ query: { id: 'abc', topic: 'payment' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs.length, 0);
});

test('webhook: pagamento aprovado e assinado credita pelo RPC idempotente', async () => {
    db.rpcs = [];
    pagamentoFalso = { id: 123, status: 'approved', external_reference: 'uuid-1|plano_2', transaction_amount: 14, currency_id: 'BRL' };
    const ts = String(Date.now());
    const r = await fn('processar-pagamento')(webhook('123', assinar('123', 'req-1', ts)));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs[0].nome, 'creditar_pagamento');
    assert.deepStrictEqual(db.rpcs[0].args, {
        p_payment_id: '123', p_auth_user_id: 'uuid-1', p_plano_id: 'plano_2', p_creditos: 3, p_valor: 14
    });
});

test('webhook: valor pago menor que o plano não credita', async () => {
    db.rpcs = [];
    pagamentoFalso = { id: 124, status: 'approved', external_reference: 'uuid-1|plano_3', transaction_amount: 7, currency_id: 'BRL' };
    const ts = String(Date.now());
    const r = await fn('processar-pagamento')(webhook('124', assinar('124', 'req-1', ts)));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(db.rpcs.length, 0);
});

test('previa-sigilo: não gasta crédito e não devolve os números', async () => {
    db.perfil = { creditos: 0, is_admin: false }; db.saldo = 0; db.rpcs = [];
    const r = await fn('previa-sigilo')(evento({ token: 'valido', body: { texto: 'Maria Padilha', metodo: 'planetaria', planeta: 'sol' } }));
    assert.strictEqual(r.statusCode, 200);
    const corpo = JSON.parse(r.body);
    assert.ok(corpo.svg.includes('feGaussianBlur'));
    assert.strictEqual(corpo.numeros, undefined);
    assert.strictEqual(db.rpcs.length, 0);
});

test('previa-sigilo: sem login dá 401; tabela e planeta inválido dão 400', async () => {
    let r = await fn('previa-sigilo')(evento({ body: { texto: 'abc', metodo: 'roda' } }));
    assert.strictEqual(r.statusCode, 401);
    r = await fn('previa-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'tabela' } }));
    assert.strictEqual(r.statusCode, 400);
    r = await fn('previa-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'planetaria', planeta: 'x' } }));
    assert.strictEqual(r.statusCode, 400);
});

test('gerar-sigilo: planetário com crédito desconta e entrega', async () => {
    db.perfil = { creditos: 1, is_admin: false }; db.saldo = 1;
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'abc', metodo: 'planetaria', planeta: 'marte' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(JSON.parse(r.body).creditos, 0);
});


test('gerar-sigilo: guarda no histórico e meus-sigilos devolve só os do usuário', async () => {
    db.perfil = { creditos: 1, is_admin: false }; db.saldo = 1; db.historico = [];
    db.historico.push({ auth_user_id: 'outra-pessoa', texto: 'x' });
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'Maria', metodo: 'roda', cor: 'prata', fundo: 'escuro' } }));
    assert.strictEqual(r.statusCode, 200);
    const meus = await fn('meus-sigilos')(evento({ method: 'GET', token: 'valido' }));
    const lista = JSON.parse(meus.body).sigilos;
    assert.strictEqual(lista.length, 1);
    assert.strictEqual(lista[0].cor, 'prata');
    assert.ok(lista[0].svg.includes('#C9CED6'));
    assert.strictEqual(lista[0].texto, 'Maria');
    // No banco não fica nada legível.
    const gravado = JSON.stringify(db.historico[1]);
    assert.ok(!gravado.includes('Maria') && !gravado.includes('<svg'));
});

test('gerar-sigilo e previa: cor ou fundo fora da lista são recusados', async () => {
    db.perfil = { creditos: 1, is_admin: false }; db.saldo = 1; db.rpcs = [];
    for (const nome of ['gerar-sigilo', 'previa-sigilo']) {
        let r = await fn(nome)(evento({ token: 'valido', body: { texto: 'abc', metodo: 'roda', cor: '"/><script>' } }));
        assert.strictEqual(r.statusCode, 400, nome);
        r = await fn(nome)(evento({ token: 'valido', body: { texto: 'abc', metodo: 'roda', fundo: 'rosa' } }));
        assert.strictEqual(r.statusCode, 400, nome);
    }
    assert.strictEqual(db.rpcs.length, 0);
});

test('apagar-conta: exige confirmação e login, e apaga perfil e login', async () => {
    let r = await fn('apagar-conta')(evento({ token: 'valido', body: {} }));
    assert.strictEqual(r.statusCode, 400);
    r = await fn('apagar-conta')(evento({ body: { confirmacao: 'APAGAR' } }));
    assert.strictEqual(r.statusCode, 401);
    db.apagados = []; db.authApagados = [];
    r = await fn('apagar-conta')(evento({ token: 'valido', body: { confirmacao: 'APAGAR' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.deepStrictEqual(db.apagados, [{ tabela: 'usuarios', auth_user_id: 'uuid-1' }]);
    assert.deepStrictEqual(db.authApagados, ['uuid-1']);
});

test('gerar-sigilo: o mesmo sigilo não é cobrado duas vezes', async () => {
    db.perfil = { creditos: 2, is_admin: false }; db.saldo = 2; db.historico = [];
    const pedido = { token: 'valido', body: { texto: 'Maria', metodo: 'roda', cor: 'prata' } };
    await fn('gerar-sigilo')(evento(pedido));
    db.perfil = { creditos: 1, is_admin: false };
    const r = await fn('gerar-sigilo')(evento(pedido));
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(JSON.parse(r.body).creditos, 1);
    assert.strictEqual(db.saldo, 1);
    assert.strictEqual(db.historico.length, 1);
    // Outro fundo é outro sigilo: cobra.
    await fn('gerar-sigilo')(evento({ token: 'valido', body: { ...pedido.body, fundo: 'claro' } }));
    assert.strictEqual(db.saldo, 0);
});

test('gerar-sigilo: se o banco falhar, não entrega nem cobra', async () => {
    db.perfil = { creditos: 1, is_admin: false }; db.saldo = 1; db.historico = [];
    db.falhaCobranca = true;
    const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'Maria', metodo: 'roda' } }));
    db.falhaCobranca = false;
    assert.strictEqual(r.statusCode, 500);
    assert.ok(!r.body.includes('<svg'));
    assert.strictEqual(db.saldo, 1);
});

test('gerar-sigilo: sem a chave de criptografia não cobra nem grava', async () => {
    const chave = process.env.CHAVE_DADOS;
    db.perfil = { creditos: 1, is_admin: false }; db.saldo = 1; db.historico = [];
    delete process.env.CHAVE_DADOS;
    try {
        const r = await fn('gerar-sigilo')(evento({ token: 'valido', body: { texto: 'Maria', metodo: 'roda' } }));
        assert.strictEqual(r.statusCode, 500);
    } finally {
        process.env.CHAVE_DADOS = chave;
    }
    assert.strictEqual(db.saldo, 1);
    assert.strictEqual(db.historico.length, 0);
});

test('criar-pagamento: quem já é ilimitado não paga de novo', async () => {
    db.perfil = { creditos: 999999, is_admin: false };
    const r = await fn('criar-pagamento')(evento({ token: 'valido', body: { planoId: 'plano_1' } }));
    assert.strictEqual(r.statusCode, 409);
});

test('painel: sem login dá 401 e quem não é dono recebe 403 sem nenhum dado', async () => {
    db.rpcs = [];
    let r = await fn('painel')(evento({ method: 'GET' }));
    assert.strictEqual(r.statusCode, 401);
    // Nem o plano ilimitado dá acesso: só is_admin.
    db.perfil = { creditos: 999999, is_admin: false };
    r = await fn('painel')(evento({ method: 'GET', token: 'valido' }));
    assert.strictEqual(r.statusCode, 403);
    assert.deepStrictEqual(Object.keys(JSON.parse(r.body)), ['erro']);
    assert.strictEqual(db.rpcs.length, 0);
});

test('painel: o dono recebe os números, com período limitado à lista', async () => {
    db.rpcs = []; db.perfil = { creditos: 0, is_admin: true };
    let r = await fn('painel')(evento({ method: 'GET', token: 'valido', query: { periodo: '7' } }));
    assert.strictEqual(r.statusCode, 200);
    r = await fn('painel')(evento({ method: 'GET', token: 'valido', query: { periodo: '99999' } }));
    assert.strictEqual(r.statusCode, 200);
    assert.deepStrictEqual(db.rpcs.filter((c) => c.nome === 'painel_do_dono').map((c) => c.args.p_dias), [7, 30]);
    assert.strictEqual(JSON.parse(r.body).etapas[0].id, 'visita');
});

test('perfil: só o dono recebe a marca de dono', async () => {
    db.perfil = { email: 'a@b.com', creditos: 999999, is_admin: false };
    let r = await fn('perfil')(evento({ method: 'GET', token: 'valido' }));
    assert.strictEqual(JSON.parse(r.body).dono, undefined);
    db.perfil = { email: 'a@b.com', creditos: 0, is_admin: true };
    r = await fn('perfil')(evento({ method: 'GET', token: 'valido' }));
    assert.strictEqual(JSON.parse(r.body).dono, true);
});

test('contar: soma só no site oficial, sem robôs e sem eventos inventados', async () => {
    const contar = (body, headers) => fn('contar')(evento({
        body, headers: { host: 'forja.example', 'user-agent': 'Mozilla/5.0 (iPhone)', ...headers }
    }));
    db.rpcs = [];
    assert.strictEqual((await contar({ evento: 'qualquer' })).statusCode, 400);
    await contar({ evento: 'visita' }, { 'user-agent': 'Googlebot/2.1' });
    await contar({ evento: 'visita' }, { host: 'deploy-preview-9--forja.example' });
    assert.strictEqual(db.rpcs.length, 0);
    assert.strictEqual((await contar({ evento: 'visita' })).statusCode, 200);
    assert.deepStrictEqual(db.rpcs, [{ nome: 'contar_acesso', args: { p_evento: 'visita' } }]);
});

test('painel: ontem e datas seguem o dia de Brasília e ficam em 90 dias', () => {
    const { lerPeriodo } = require('../netlify/functions/painel');
    const agora = Date.parse('2026-12-30T01:00:00Z'); // ainda 29/12 em Brasília
    assert.deepStrictEqual(lerPeriodo('hoje', agora), { inicio: '2026-12-29', fim: '2026-12-29', dias: 1 });
    assert.deepStrictEqual(lerPeriodo('ontem', agora), { inicio: '2026-12-28', fim: '2026-12-28', dias: 2 });
    assert.deepStrictEqual(lerPeriodo('2026-12-27', agora), { inicio: '2026-12-27', fim: '2026-12-27', dias: 3 });
    assert.deepStrictEqual(lerPeriodo('7', agora), { inicio: '2026-12-23', fim: '2026-12-29', dias: 7 });
    for (const ruim of ['2026-12-30', '2020-01-01', '2026-99-99', 'constructor', undefined]) {
        assert.strictEqual(lerPeriodo(ruim, agora).dias, 30, String(ruim));
    }
});

test('contar: mapa de calor só aceita nomes e posições conhecidos', async () => {
    const mapa = (extra) => fn('contar')(evento({
        body: { evento: 'mapa', pagina: 'inicio', tela: 'celular', ...extra },
        headers: { host: 'forja.example', 'user-agent': 'Mozilla/5.0 (iPhone)' }
    }));
    db.rpcs = [];
    const clique = { zona: 'plano_7', x: 0, y: 19 };
    for (const ruim of [
        {}, { pagina: '__proto__', vistos: ['pagina'] }, { tela: 'tv', vistos: ['pagina'] },
        { vistos: ['constructor'] }, { etapas: ['visita'] }, { etapas: 'entrou' },
        { cliques: [{ ...clique, x: 12 }] }, { cliques: [{ ...clique, y: 1.5 }] }, { cliques: [null] },
        { cliques: [{ ...clique, zona: 'forjar' }] }, { cliques: Array(61).fill(clique) }
    ]) assert.strictEqual((await mapa(ruim)).statusCode, 400, JSON.stringify(ruim));
    assert.strictEqual(db.rpcs.length, 0);

    const r = await mapa({ vistos: ['pagina', 'topo'], etapas: ['ficou_10s'], cliques: [{ ...clique, texto: 'segredo' }] });
    assert.strictEqual(r.statusCode, 200);
    assert.deepStrictEqual(db.rpcs, [{ nome: 'registrar_mapa', args: {
        p_pagina: 'inicio', p_tela: 'celular', p_etapas: ['ficou_10s'], p_vistos: ['pagina', 'topo'], p_cliques: [clique]
    } }]);
});

test('mapa: os nomes do HTML são os mesmos aceitos pelo servidor', () => {
    const fs = require('node:fs');
    const { PAGINAS } = require('../netlify/lib/mapa');
    for (const [id, p] of Object.entries(PAGINAS)) {
        const html = fs.readFileSync(path.join(__dirname, '..', p.arquivo), 'utf8');
        const nomes = (attr) => [...html.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map((m) => m[1]).sort();
        assert.deepStrictEqual(nomes('data-pagina'), [id]);
        assert.deepStrictEqual(nomes('data-secao'), Object.keys(p.secoes).sort());
        assert.deepStrictEqual(nomes('data-mapa'), Object.keys(p.itens).sort());
    }
});

test('contar: acesso de fora do Brasil fica à parte e não entra no mapa', async () => {
    const contar = (body, headers) => fn('contar')(evento({
        body, headers: { host: 'forja.example', 'user-agent': 'Mozilla/5.0 (iPhone)', ...headers }
    }));
    const geo = (code) => ({ 'x-nf-geo': Buffer.from(JSON.stringify({ country: { code } })).toString('base64') });
    const mapa = { evento: 'mapa', pagina: 'inicio', tela: 'celular', vistos: ['pagina'] };
    db.rpcs = [];
    await contar({ evento: 'visita' }, { 'x-country': 'US' });
    await contar({ evento: 'visita' }, geo('SE'));
    assert.strictEqual((await contar(mapa, { 'x-country': 'US' })).statusCode, 200);
    await contar({ evento: 'sigilo_gratis' }, geo('US'));
    assert.deepStrictEqual(db.rpcs.map((r) => r.args.p_evento), ['visita_de_fora', 'visita_de_fora']);

    db.rpcs = [];
    await contar({ evento: 'visita' }, { 'x-country': 'BR' });
    await contar({ evento: 'visita' }, geo('BR'));
    await contar({ evento: 'visita' }, { 'x-nf-geo': 'lixo' });
    await contar(mapa, geo('BR'));
    assert.deepStrictEqual(db.rpcs.map((r) => r.args.p_evento || r.nome), ['visita', 'visita', 'visita', 'registrar_mapa']);
});

test('config: login antes de criar só para quem está fora do Brasil', async () => {
    process.env.SUPABASE_ANON_KEY = 'anon';
    const pede = async (headers) => JSON.parse((await fn('config')(evento({ method: 'GET', headers }))).body).loginAntesDeCriar;
    assert.strictEqual(await pede({ 'x-country': 'US' }), true);
    assert.strictEqual(await pede({ 'x-country': 'BR' }), false);
    assert.strictEqual(await pede({}), false); // país desconhecido: como no Brasil
});
