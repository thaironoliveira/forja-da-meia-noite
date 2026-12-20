// Entrega ao navegador só a configuração PÚBLICA do Supabase (URL + chave anon).
// A service key nunca sai do servidor.

const { json, erro } = require('../lib/http');

exports.handler = async function () {
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        console.error('config: SUPABASE_URL ou SUPABASE_ANON_KEY ausentes');
        return erro(500, 'Serviço indisponível no momento.');
    }
    return json(200, { supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY });
};
