// Números do site, só para o dono. Quem decide é a coluna is_admin no banco,
// conferida aqui a cada pedido: a página painel.html sozinha não mostra nada.

const { json, erro } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken, perfilDoUsuario } = require('../lib/supabase');

const PERIODOS = ['7', '30', '90'];

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return erro(405, 'Método não permitido.');

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const perfil = await perfilDoUsuario(authUser);
        if (perfil.is_admin !== true) return erro(403, 'Esta página é só do dono do site.');

        const pedido = (event.queryStringParameters || {}).dias;
        const dias = PERIODOS.includes(pedido) ? Number(pedido) : 30;
        const { data, error } = await supabaseAdmin().rpc('painel_do_dono', { p_dias: dias });
        if (error) throw error;
        return json(200, data);
    } catch (e) {
        console.error('painel:', e.message);
        return erro(500, 'Não foi possível carregar o painel.');
    }
};
