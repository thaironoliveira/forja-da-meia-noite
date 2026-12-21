// Gera um sigilo Premium (Roda Numérica ou SVG). Desconta 1 crédito no banco,
// de forma atômica, ANTES de devolver o desenho.

const { json, erro, lerCorpo } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken, perfilDoUsuario, ehPremium } = require('../lib/supabase');
const { gerarSvg, METODOS, PLANETAS, MAX_TEXTO } = require('../lib/sigilo');

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return erro(405, 'Método não permitido.');

    const corpo = lerCorpo(event);
    if (!corpo) return erro(400, 'Pedido inválido.');
    const { texto, metodo, planeta } = corpo;

    if (typeof texto !== 'string' || texto.length > MAX_TEXTO) {
        return erro(400, `Digite uma intenção de até ${MAX_TEXTO} caracteres.`);
    }
    if (!METODOS.includes(metodo)) return erro(400, 'Método inválido.');
    if (metodo === 'planetaria' && !PLANETAS.includes(planeta)) return erro(400, 'Planeta inválido.');

    const sigilo = gerarSvg(texto, metodo, { planeta });
    if (!sigilo.numeros.length) {
        return erro(400, 'A intenção precisa ter pelo menos uma consoante.');
    }

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const perfil = await perfilDoUsuario(authUser);
        let creditos = null;

        if (!ehPremium(perfil)) {
            const { data, error } = await supabaseAdmin()
                .rpc('gastar_credito', { p_auth_user_id: authUser.id });
            if (error) throw error;
            if (data === null || data === undefined) {
                return erro(402, 'Créditos insuficientes.');
            }
            creditos = data;
        }

        return json(200, {
            svg: sigilo.svg,
            letras: sigilo.letras,
            numeros: sigilo.numeros,
            creditos,
            premium: ehPremium(perfil)
        });
    } catch (e) {
        console.error('gerar-sigilo:', e.message);
        return erro(500, 'Não foi possível gerar o sigilo. Seu crédito não foi usado.');
    }
};
