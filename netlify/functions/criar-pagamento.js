// Cria o link de pagamento do Mercado Pago para o usuário logado.

const { MercadoPagoConfig, Preference } = require('mercadopago');
const { json, erro, lerCorpo } = require('../lib/http');
const { usuarioDoToken, perfilDoUsuario } = require('../lib/supabase');
const { PLANOS, ILIMITADO } = require('../lib/planos');

// SITE_URL pode ser definido à mão; senão usa a URL que o próprio Netlify informa.
function urlDoSite() {
    return (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return erro(405, 'Método não permitido.');

    const corpo = lerCorpo(event);
    if (!corpo) return erro(400, 'Pedido inválido.');

    const planoId = corpo.planoId;
    const plano = Object.prototype.hasOwnProperty.call(PLANOS, planoId) ? PLANOS[planoId] : null;
    if (!plano) return erro(404, 'Plano não encontrado.');

    const site = urlDoSite();
    const { MERCADO_PAGO_ACCESS_TOKEN } = process.env;
    if (!site || !MERCADO_PAGO_ACCESS_TOKEN) {
        console.error('criar-pagamento: SITE_URL/URL ou MERCADO_PAGO_ACCESS_TOKEN ausentes');
        return erro(500, 'Pagamento indisponível no momento.');
    }

    try {
        const authUser = await usuarioDoToken(event);
        if (!authUser) return erro(401, 'Faça login novamente.');
        const perfil = await perfilDoUsuario(authUser); // garante que a conta existe antes de pagar
        if (perfil.creditos >= ILIMITADO) {
            return erro(409, 'Você já tem acesso ilimitado. Não precisa comprar de novo.');
        }

        const cliente = new MercadoPagoConfig({ accessToken: MERCADO_PAGO_ACCESS_TOKEN });
        const preferencia = await new Preference(cliente).create({
            body: {
                items: [{
                    id: planoId,
                    title: plano.nome,
                    unit_price: plano.preco,
                    quantity: 1,
                    currency_id: 'BRL'
                }],
                payer: { email: authUser.email },
                // Só o id interno do usuário e o plano. Sem e-mail e sem quantidade de créditos.
                external_reference: `${authUser.id}|${planoId}`,
                back_urls: {
                    success: `${site}/gerador.html?pagamento=sucesso`,
                    failure: `${site}/pagamento.html?pagamento=falha`,
                    pending: `${site}/gerador.html?pagamento=pendente`
                },
                auto_return: 'approved',
                notification_url: `${site}/.netlify/functions/processar-pagamento`
            }
        });

        return json(200, { link_pagamento: preferencia.init_point });
    } catch (e) {
        console.error('criar-pagamento:', e.message);
        return erro(500, 'Não foi possível criar o pagamento. Tente novamente.');
    }
};
