// Gera um sigilo Premium (Roda Numérica ou SVG). Desconta 1 crédito no banco,
// de forma atômica, ANTES de devolver o desenho.

const { json, erro, lerCorpo } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken, perfilDoUsuario, ehPremium } = require('../lib/supabase');
const { sigiloCifrado } = require('../lib/cripto');
const { gerarSvg, METODOS, PLANETAS, CORES, FUNDOS, MAX_TEXTO } = require('../lib/sigilo');

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return erro(405, 'Método não permitido.');

    const corpo = lerCorpo(event);
    if (!corpo) return erro(400, 'Pedido inválido.');
    const { texto, metodo, planeta } = corpo;
    const cor = corpo.cor || 'dourado';
    const fundo = corpo.fundo || 'transparente';

    if (typeof texto !== 'string' || texto.length > MAX_TEXTO) {
        return erro(400, `Digite uma intenção de até ${MAX_TEXTO} caracteres.`);
    }
    if (!METODOS.includes(metodo)) return erro(400, 'Método inválido.');
    if (metodo === 'planetaria' && !PLANETAS.includes(planeta)) return erro(400, 'Planeta inválido.');
    if (!Object.prototype.hasOwnProperty.call(CORES, cor) || !FUNDOS.includes(fundo)) {
        return erro(400, 'Cor ou fundo inválido.');
    }

    const sigilo = gerarSvg(texto, metodo, { planeta, cor, fundo });
    if (!sigilo.numeros.length) {
        return erro(400, 'A intenção precisa ter pelo menos uma consoante.');
    }

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const perfil = await perfilDoUsuario(authUser);
        const premium = ehPremium(perfil);

        // O banco confere, cobra e guarda no histórico de uma vez só. O mesmo sigilo já
        // pago antes sai de graça, mesmo com dois pedidos chegando juntos.
        const cifrado = sigiloCifrado(authUser.id, texto, sigilo.svg);
        const { data, error } = await supabaseAdmin().rpc('cobrar_sigilo', {
            p_auth_user_id: authUser.id,
            p_impressao: cifrado.impressao,
            p_metodo: metodo,
            p_planeta: metodo === 'planetaria' ? planeta : null,
            p_cor: cor,
            p_texto: cifrado.texto,
            p_svg: cifrado.svg
        });
        if (error) throw error;
        if (data.situacao === 'sem_credito') return erro(402, 'Créditos insuficientes.');

        return json(200, {
            svg: sigilo.svg,
            letras: sigilo.letras,
            numeros: sigilo.numeros,
            creditos: premium ? null : data.creditos,
            premium
        });
    } catch (e) {
        console.error('gerar-sigilo:', e.message);
        return erro(500, 'Não foi possível gerar o sigilo. Seu crédito não foi usado.');
    }
};
