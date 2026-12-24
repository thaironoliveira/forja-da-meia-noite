// Devolve os créditos e o status do usuário logado (identificado pelo token).

const { json, erro } = require('../lib/http');
const { usuarioDoToken, perfilDoUsuario, ehPremium } = require('../lib/supabase');

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return erro(405, 'Método não permitido.');

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const perfil = await perfilDoUsuario(authUser);
        const premium = ehPremium(perfil);
        return json(200, {
            email: perfil.email,
            creditos: premium ? null : perfil.creditos,
            premium,
            ...(perfil.is_admin ? { dono: true } : {})
        });
    } catch (e) {
        console.error('perfil:', e.message);
        return erro(500, 'Não foi possível carregar seu perfil.');
    }
};
