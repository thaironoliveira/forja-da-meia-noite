// País de quem acessa, descoberto pelo Netlify a partir da conexão ("BR", "US"...).
// É usado só na hora e não é gravado. Pode vir null, e VPN muda o resultado.

function paisDoAcesso(event) {
    if (event.headers['x-country']) return event.headers['x-country'].toUpperCase();
    try {
        const geo = JSON.parse(Buffer.from(event.headers['x-nf-geo'], 'base64').toString('utf8'));
        return geo.country.code.toUpperCase();
    } catch (e) {
        return null;
    }
}

// Sem saber o país, trata como Brasil: melhor não travar nem deixar de contar um cliente daqui.
function ehDeFora(event) {
    const pais = paisDoAcesso(event);
    return Boolean(pais) && pais !== 'BR';
}

module.exports = { ehDeFora };
