// Lista os últimos sigilos Premium do usuário logado (já pagos: baixar de novo não custa nada).

const { json, erro } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken } = require('../lib/supabase');

const LIMITE = 30;

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return erro(405, 'Método não permitido.');

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const { data, error } = await supabaseAdmin()
            .from('sigilos')
            .select('id, metodo, planeta, cor, texto, svg, criado_em')
            .eq('auth_user_id', authUser.id)
            .order('criado_em', { ascending: false })
            .limit(LIMITE);
        if (error) throw error;

        return json(200, { sigilos: data || [] });
    } catch (e) {
        console.error('meus-sigilos:', e.message);
        return erro(500, 'Não foi possível carregar seus sigilos.');
    }
};
