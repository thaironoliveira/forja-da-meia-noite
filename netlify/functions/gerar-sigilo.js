// Gera um sigilo Premium (Roda Numérica ou SVG). Desconta 1 crédito no banco,
// de forma atômica, ANTES de devolver o desenho.

const { json, erro, lerCorpo } = require('../lib/http');
const { supabaseAdmin, usuarioDoToken, perfilDoUsuario, ehPremium } = require('../lib/supabase');
const { impressaoDoSigilo, sigiloCifrado } = require('../lib/cripto');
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
        let creditos = null;

        // O mesmo sigilo já pago antes sai de graça, sem gastar outro crédito.
        // Sem impressão = linha antiga, ainda não criptografada: compara direto.
        const impressao = impressaoDoSigilo(authUser.id, texto, sigilo.svg);
        const { data: anteriores, error: erroBusca } = await supabaseAdmin()
            .from('sigilos')
            .select('impressao, texto, svg')
            .eq('auth_user_id', authUser.id)
            .or(`impressao.eq.${impressao},impressao.is.null`)
            .order('criado_em', { ascending: false })
            .limit(100);
        if (erroBusca) throw erroBusca;
        if ((anteriores || []).some((s) => s.impressao === impressao || (s.texto === texto && s.svg === sigilo.svg))) {
            return json(200, {
                svg: sigilo.svg,
                letras: sigilo.letras,
                numeros: sigilo.numeros,
                creditos: ehPremium(perfil) ? null : perfil.creditos,
                premium: ehPremium(perfil)
            });
        }

        if (!ehPremium(perfil)) {
            const { data, error } = await supabaseAdmin()
                .rpc('gastar_credito', { p_auth_user_id: authUser.id });
            if (error) throw error;
            if (data === null || data === undefined) {
                return erro(402, 'Créditos insuficientes.');
            }
            creditos = data;
        }

        // Guarda no histórico. Se falhar, o sigilo já pago é entregue mesmo assim.
        const { error: erroHistorico } = await supabaseAdmin().from('sigilos').insert({
            auth_user_id: authUser.id,
            metodo,
            planeta: metodo === 'planetaria' ? planeta : null,
            cor,
            ...sigiloCifrado(authUser.id, texto, sigilo.svg)
        });
        if (erroHistorico) console.error('gerar-sigilo: histórico', erroHistorico.message);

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
