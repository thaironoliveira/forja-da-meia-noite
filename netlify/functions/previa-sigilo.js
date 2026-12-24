// Prévia de um sigilo Premium: um desenho sorteado no mesmo estilo, borrado e com
// marca d'água. Não gasta crédito e nada do sigilo verdadeiro sai do servidor.

const { json, erro, lerCorpo } = require('../lib/http');
const { usuarioDoToken } = require('../lib/supabase');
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
    if (!METODOS.includes(metodo) || metodo === 'tabela') return erro(400, 'Método inválido.');
    if (metodo === 'planetaria' && !PLANETAS.includes(planeta)) return erro(400, 'Planeta inválido.');
    if (!Object.prototype.hasOwnProperty.call(CORES, cor) || !FUNDOS.includes(fundo)) {
        return erro(400, 'Cor ou fundo inválido.');
    }

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');

        const sigilo = gerarSvg(texto, metodo, { planeta, cor, fundo, previa: true });
        if (!sigilo.numeros.length) {
            return erro(400, 'A intenção precisa ter pelo menos uma consoante.');
        }
        // Sem letras nem números: só a imagem borrada.
        return json(200, { svg: sigilo.svg });
    } catch (e) {
        console.error('previa-sigilo:', e.message);
        return erro(500, 'Não foi possível gerar a prévia.');
    }
};
