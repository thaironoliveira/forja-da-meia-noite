// Entrega ao navegador só a configuração PÚBLICA do Supabase (URL + chave anon).
// A service key nunca sai do servidor. Diz também se o login vem antes do sigilo grátis,
// que é a regra para quem acessa de fora do Brasil.

const { json, erro } = require('../lib/http');
const { ehDeFora } = require('../lib/pais');

exports.handler = async function (event) {
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        console.error('config: SUPABASE_URL ou SUPABASE_ANON_KEY ausentes');
        return erro(500, 'Serviço indisponível no momento.');
    }
    return json(200, { supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY, loginAntesDeCriar: ehDeFora(event) });
};
