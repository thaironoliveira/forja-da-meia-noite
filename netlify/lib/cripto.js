// Criptografia dos dados pessoais antes de irem para o banco (AES-256-GCM).
// A chave (CHAVE_DADOS) fica só no Netlify, nunca no banco nem no repositório:
// quem conseguir uma cópia do banco vê apenas texto embaralhado.
// ATENÇÃO: sem a CHAVE_DADOS os dados não podem ser recuperados. Não troque nem apague.

const crypto = require('node:crypto');

const PREFIXO = 'fj1:'; // marca o que já está criptografado e a versão do formato

function chave(uso) {
    const mestra = Buffer.from(process.env.CHAVE_DADOS || '', 'base64');
    if (mestra.length !== 32) throw new Error('CHAVE_DADOS ausente ou inválida (32 bytes em base64)');
    return Buffer.from(crypto.hkdfSync('sha256', mestra, '', `forja:${uso}`, 32));
}

// "contexto" (campo + dono) prende o valor ao lugar dele: copiado para a linha
// de outra pessoa ou para outro campo, ele não abre.
function cifrar(valor, campo, donoId) {
    if (valor === null || valor === undefined) return null;
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chave('cifra'), iv);
    c.setAAD(Buffer.from(`${campo}|${donoId}`));
    const dados = Buffer.concat([c.update(String(valor), 'utf8'), c.final()]);
    return PREFIXO + Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
}

function decifrar(valor, campo, donoId) {
    // Linha antiga, que a função cifrar-antigos ainda não alcançou.
    if (typeof valor !== 'string' || !valor.startsWith(PREFIXO)) return valor;
    const bruto = Buffer.from(valor.slice(PREFIXO.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chave('cifra'), bruto.subarray(0, 12), { authTagLength: 16 });
    d.setAAD(Buffer.from(`${campo}|${donoId}`));
    d.setAuthTag(bruto.subarray(12, 28));
    return Buffer.concat([d.update(bruto.subarray(28)), d.final()]).toString('utf8');
}

// Identifica um sigilo já pago sem precisar abrir o texto. Só dá para calcular com a chave.
function impressaoDoSigilo(donoId, texto, svg) {
    return crypto.createHmac('sha256', chave('impressao'))
        .update(JSON.stringify([donoId, texto, svg])).digest('hex');
}

// Colunas criptografadas de um sigilo.
function sigiloCifrado(donoId, texto, svg) {
    return {
        texto: cifrar(texto, 'sigilos.texto', donoId),
        svg: cifrar(svg, 'sigilos.svg', donoId),
        impressao: impressaoDoSigilo(donoId, texto, svg)
    };
}

module.exports = { PREFIXO, cifrar, decifrar, impressaoDoSigilo, sigiloCifrado };
