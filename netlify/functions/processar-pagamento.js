// Webhook do Mercado Pago. Confere a assinatura, busca o pagamento direto
// na API do Mercado Pago, confere o valor e credita UMA vez por pagamento.

const { MercadoPagoConfig, Payment, WebhookSignatureValidator } = require('mercadopago');
const { supabaseAdmin } = require('../lib/supabase');
const { PLANOS } = require('../lib/planos');

const ok = () => ({ statusCode: 200, body: 'OK' });

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: '' };

    const { MERCADO_PAGO_ACCESS_TOKEN, MERCADO_PAGO_WEBHOOK_SECRET } = process.env;
    if (!MERCADO_PAGO_ACCESS_TOKEN || !MERCADO_PAGO_WEBHOOK_SECRET) {
        console.error('webhook: MERCADO_PAGO_ACCESS_TOKEN ou MERCADO_PAGO_WEBHOOK_SECRET ausentes');
        return { statusCode: 500, body: '' };
    }

    const query = event.queryStringParameters || {};
    let corpo = {};
    try { corpo = JSON.parse(event.body || '{}'); } catch (e) { /* corpo vazio */ }

    const tipo = query.type || query.topic || corpo.type;
    if (tipo !== 'payment') return ok();

    // O Mercado Pago assina usando o data.id da URL.
    const dataId = query['data.id'];
    if (!dataId) return ok();

    try {
        WebhookSignatureValidator.validate({
            xSignature: event.headers['x-signature'],
            xRequestId: event.headers['x-request-id'],
            dataId,
            secret: MERCADO_PAGO_WEBHOOK_SECRET,
            toleranceSeconds: 600
        });
    } catch (e) {
        console.warn('webhook: assinatura recusada', e.reason || e.message);
        return { statusCode: 401, body: '' };
    }

    try {
        const cliente = new MercadoPagoConfig({ accessToken: MERCADO_PAGO_ACCESS_TOKEN });
        const pagamento = await new Payment(cliente).get({ id: dataId });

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
