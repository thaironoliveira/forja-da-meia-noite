// Apaga a conta do usuário logado (LGPD): perfil, histórico e login.
// Os registros de pagamento ficam por obrigação fiscal, mas sem ligação com a pessoa.

const { json, erro, lerCorpo } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken } = require('../lib/supabase');

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return erro(405, 'Método não permitido.');

    const corpo = lerCorpo(event);
    if (!corpo || corpo.confirmacao !== 'APAGAR') {
        return erro(400, 'Confirmação inválida.');
    }

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const db = supabaseAdmin();
        const { error: erroPerfil } = await db.from('usuarios').delete().eq('auth_user_id', authUser.id);
        if (erroPerfil) throw erroPerfil;

        // Apaga o login; o histórico de sigilos vai junto (on delete cascade).
        const { error: erroAuth } = await db.auth.admin.deleteUser(authUser.id);
        if (erroAuth) throw erroAuth;

        return json(200, { apagada: true });
    } catch (e) {
        console.error('apagar-conta:', e.message);
        return erro(500, 'Não foi possível apagar a conta agora. Tente de novo ou fale conosco.');
    }
};
