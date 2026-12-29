// Conta acessos de forma anônima: soma 1 no total do dia e não guarda mais nada
// (nem IP, nem aparelho, nem conta).
// O evento "mapa" traz um lote do mapa de calor: partes vistas e posição dos toques. Só o endereço oficial do site conta.

const { json, erro, lerCorpo } = require('../lib/http');
const { supabaseAdmin } = require('../lib/supabase');
const { lerLote } = require('../lib/mapa');
const { ehDeFora } = require('../lib/pais');

const EVENTOS = ['visita', 'sigilo_gratis'];
const ROBOS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse/i;

// Prévias de deploy usam o mesmo banco, mas não são visitas de verdade.
function ehSiteOficial(event) {
    if (!process.env.URL) return true;
    return event.headers.host === new URL(process.env.URL).host;
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return erro(405, 'Método não permitido.');

    const corpo = lerCorpo(event);
    const lote = corpo && corpo.evento === 'mapa' ? lerLote(corpo) : null;
    if (!corpo || (!lote && !EVENTOS.includes(corpo.evento))) return erro(400, 'Pedido inválido.');

    const agente = event.headers['user-agent'] || '';
    if (!agente || ROBOS.test(agente) || !ehSiteOficial(event)) return json(200, {});

    // Robôs que se passam por celular (revisão de anúncios, verificadores) acessam de fora
    // do Brasil. Ficam em uma contagem à parte.
    const deFora = ehDeFora(event);
    if (deFora && corpo.evento !== 'visita') return json(200, {});

    try {
        const { error } = lote
            ? await supabaseAdmin().rpc('registrar_mapa', lote)
            : await supabaseAdmin().rpc('contar_acesso', { p_evento: deFora ? 'visita_de_fora' : corpo.evento });
        if (error) throw error;
        return json(200, {});
    } catch (e) {
        console.error('contar:', e.message);
        return erro(500, 'Não foi possível contar.');
    }
};
