// Lista os últimos sigilos Premium do usuário logado (já pagos: baixar de novo não custa nada).

const { json, erro } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken } = require('../lib/supabase');
const { decifrar } = require('../lib/cripto');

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

        const sigilos = [];
        for (const s of data || []) {
            try {
                sigilos.push({
                    ...s,
                    texto: decifrar(s.texto, 'sigilos.texto', authUser.id),
                    svg: decifrar(s.svg, 'sigilos.svg', authUser.id)
                });
            } catch (e) {
                // Uma linha com defeito não esconde as outras.
                console.error('meus-sigilos: não abriu o sigilo', s.id, e.message);
            }
        }
        return json(200, { sigilos });
    } catch (e) {
        console.error('meus-sigilos:', e.message);
        return erro(500, 'Não foi possível carregar seus sigilos.');
    }
};
