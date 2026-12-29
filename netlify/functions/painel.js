// Números do site, só para o dono. Quem decide é a coluna is_admin no banco,
// conferida aqui a cada pedido: a página painel.html sozinha não mostra nada.

const { json, erro } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken, perfilDoUsuario } = require('../lib/supabase');

const { ETAPAS, PAGINAS, COLUNAS, LINHAS } = require('../lib/mapa');

const PERIODOS = { 7: 7, 30: 30, 90: 90 };
const MAX_DIAS = 90;
const UM_DIA = 24 * 60 * 60 * 1000;

// Dias no formato 2026-12-29, no horário de Brasília. Aceita "hoje", "ontem",
// uma data dos últimos 90 dias ou um período da lista. O resto vira 30 dias.
function lerPeriodo(pedido, agora = Date.now()) {
    const hoje = new Date(agora).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const antes = (n) => new Date(Date.parse(hoje) - n * UM_DIA).toISOString().slice(0, 10);
    const umDia = (n) => ({ inicio: antes(n), fim: antes(n), dias: n + 1 });
    if (pedido === 'hoje') return umDia(0);
    if (pedido === 'ontem') return umDia(1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(pedido || '')) {
        const atras = (Date.parse(hoje) - Date.parse(pedido)) / UM_DIA;
        if (Number.isInteger(atras) && atras >= 0 && atras < MAX_DIAS) return umDia(atras);
    }
    const dias = Object.hasOwn(PERIODOS, pedido || '') ? PERIODOS[pedido] : 30;
    return { inicio: antes(dias - 1), fim: hoje, dias };
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return erro(405, 'Método não permitido.');

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const perfil = await perfilDoUsuario(authUser);
        if (perfil.is_admin !== true) return erro(403, 'Esta página é só do dono do site.');

        const { inicio, fim, dias } = lerPeriodo((event.queryStringParameters || {}).periodo);
        const db = supabaseAdmin();
        const [numeros, mapa] = await Promise.all([
            db.rpc('painel_do_dono', { p_dias: dias }), // sempre termina hoje; o corte é logo abaixo
            db.rpc('mapa_do_site', { p_inicio: inicio, p_fim: fim })
        ]);
        if (numeros.error) throw numeros.error;
        if (mapa.error) throw mapa.error;
        return json(200, {
            ...numeros.data,
            inicio,
            fim,
            dias: numeros.data.dias.filter((d) => d.dia >= inicio && d.dia <= fim),
            medindo_desde: mapa.data.medindo_desde,
            visitas_de_fora: Number(mapa.data.etapas.visita_de_fora) || 0,
            etapas: ETAPAS.map(([id, nome]) => ({ id, nome, total: Number(mapa.data.etapas[id]) || 0 })),
            mapa: { paginas: PAGINAS, colunas: COLUNAS, linhas: LINHAS, pontos: mapa.data.mapa }
        });
    } catch (e) {
        console.error('painel:', e.message);
        return erro(500, 'Não foi possível carregar o painel.');
    }
};

exports.lerPeriodo = lerPeriodo;
