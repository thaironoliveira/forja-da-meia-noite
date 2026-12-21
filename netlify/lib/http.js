// Respostas HTTP padronizadas. Nunca devolve detalhes internos ao navegador.

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify(body)
    };
}

function erro(statusCode, mensagem) {
    return json(statusCode, { erro: mensagem });
}

function lerCorpo(event) {
    if (!event.body) return {};
    try {
        const texto = event.isBase64Encoded
            ? Buffer.from(event.body, 'base64').toString('utf8')
            : event.body;
        const dados = JSON.parse(texto);
        return dados && typeof dados === 'object' ? dados : {};
    } catch (e) {
        return null;
    }
}

module.exports = { json, erro, lerCorpo };
