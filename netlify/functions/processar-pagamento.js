// Webhook do Mercado Pago. Confere a assinatura, busca o pagamento direto
// na API do Mercado Pago, confere o valor e credita UMA vez por pagamento.

const { MercadoPagoConfig, Payment, WebhookSignatureValidator } = require('mercadopago');
const { supabaseAdmin } = require('../lib/supabase');
const { PLANOS } = require('../lib/planos');

const ok = () => ({ statusCode: 200, body: 'OK' });

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: '' };

    const { MERCADO_PAGO_ACCESS_TOKEN, MERCADO_PAGO_WEBHOOK_SECRET = '' } = process.env;
    if (!MERCADO_PAGO_ACCESS_TOKEN) {
        console.error('webhook: MERCADO_PAGO_ACCESS_TOKEN ausente');
        return { statusCode: 500, body: '' };
    }

    const query = event.queryStringParameters || {};
    let corpo = {};
    try { corpo = JSON.parse(event.body || '{}'); } catch (e) { /* corpo vazio */ }

    const tipo = query.type || query.topic || corpo.type || corpo.topic;
    if (tipo !== 'payment') return ok();

    // Formato novo: ?data.id=123&type=payment (assinado).
    // Formato antigo (IPN): ?id=123&topic=payment (sem assinatura).
    const dataId = query['data.id'] || query.id || (corpo.data && corpo.data.id);
    if (!dataId || !/^\d+$/.test(String(dataId))) return ok();

    // A assinatura é só uma camada extra. O que decide o crédito é a consulta
    // abaixo, feita com o NOSSO token direto na API do Mercado Pago: um aviso
    // falso não consegue inventar um pagamento aprovado. Por isso uma assinatura
    // que não confere fica registrada no log, mas não trava o crédito.
    if (event.headers['x-signature']) {
        try {
            WebhookSignatureValidator.validate({
                xSignature: event.headers['x-signature'],
                xRequestId: event.headers['x-request-id'],
                dataId: String(dataId),
                secret: MERCADO_PAGO_WEBHOOK_SECRET,
                toleranceSeconds: 600
            });
        } catch (e) {
            console.warn('webhook: assinatura não conferiu, verificando na API do Mercado Pago:', e.reason || e.message);
        }
    }

    try {
        const cliente = new MercadoPagoConfig({ accessToken: MERCADO_PAGO_ACCESS_TOKEN });
        const pagamento = await new Payment(cliente).get({ id: String(dataId) });

        if (pagamento.status !== 'approved') return ok();

        const [authUserId, planoId] = String(pagamento.external_reference || '').split('|');
        const plano = Object.prototype.hasOwnProperty.call(PLANOS, planoId) ? PLANOS[planoId] : null;
        if (!authUserId || !plano) {
            console.error('webhook: referência inválida no pagamento', pagamento.id);
            return ok();
        }

        if (pagamento.currency_id !== 'BRL' || Number(pagamento.transaction_amount) < plano.preco) {
            console.error('webhook: valor pago não confere com o plano', pagamento.id);
            return ok();
        }

        const { data: creditou, error } = await supabaseAdmin().rpc('creditar_pagamento', {
            p_payment_id: String(pagamento.id),
            p_auth_user_id: authUserId,
            p_plano_id: planoId,
            p_creditos: plano.creditos,
            p_valor: Number(pagamento.transaction_amount)
        });
        if (error) throw error;

        console.log(creditou
            ? `webhook: pagamento ${pagamento.id} creditado (${planoId})`
            : `webhook: pagamento ${pagamento.id} já tinha sido creditado`);
        return ok();
    } catch (e) {
        // 500 faz o Mercado Pago tentar de novo mais tarde.
        console.error('webhook:', e.message);
        return { statusCode: 500, body: '' };
    }
};
