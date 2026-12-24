// Roda sozinha de hora em hora (netlify.toml). Criptografa o que foi gravado antes de
// existir a criptografia e tira nome e WhatsApp do cadastro de login do Supabase,
// onde ficariam em texto aberto. Quando não há nada pendente, não faz nada.
// Não recebe nem devolve dados pessoais.

const { supabaseAdmin } = require('../lib/supabase');
const { PREFIXO, cifrar, sigiloCifrado } = require('../lib/cripto');

const LOTE = 100;

async function cifrarSigilos(db) {
    const { data, error } = await db.from('sigilos')
        .select('id, auth_user_id, texto, svg')
        .not('texto', 'like', `${PREFIXO}%`)
        .limit(LOTE);
    if (error) throw error;
    for (const s of data) {
        const { error: falha } = await db.from('sigilos')
            .update(sigiloCifrado(s.auth_user_id, s.texto, s.svg)).eq('id', s.id);
        if (falha) throw falha;
    }
    return data.length;
}

async function cifrarCadastros(db, campo) {
    const { data, error } = await db.from('usuarios')
        .select(`id, auth_user_id, ${campo}`)
        .not('auth_user_id', 'is', null)
        .not(campo, 'like', `${PREFIXO}%`)
        .limit(LOTE);
    if (error) throw error;
    for (const u of data) {
        const { error: falha } = await db.from('usuarios')
            .update({ [campo]: cifrar(u[campo], `usuarios.${campo}`, u.auth_user_id) }).eq('id', u.id);
        if (falha) throw falha;
    }
    return data.length;
}

exports.handler = async function () {
    try {
        const db = supabaseAdmin();
        const sigilos = await cifrarSigilos(db);
        const nomes = await cifrarCadastros(db, 'nome');
        const whatsapps = await cifrarCadastros(db, 'whatsapp');
        const { data: logins, error } = await db.rpc('limpar_dados_do_login');
        if (error) throw error;
        console.log(`cifrar-antigos: ${sigilos} sigilos, ${nomes} nomes, ${whatsapps} whatsapps, ${logins} logins`);
        return { statusCode: 200, body: '' };
    } catch (e) {
        console.error('cifrar-antigos:', e.message);
        return { statusCode: 500, body: '' };
    }
};
