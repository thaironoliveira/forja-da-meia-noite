// Acesso ao Supabase pelo servidor e identificação do usuário pelo token de login.

const { createClient } = require('@supabase/supabase-js');
const { ILIMITADO } = require('./planos');
const { cifrar } = require('./cripto');

let cliente;

function supabaseAdmin() {
    if (!cliente) {
        const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
        if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
            throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_KEY não configurados');
        }
        cliente = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
            auth: { persistSession: false, autoRefreshToken: false }
        });
    }
    return cliente;
}

function lerToken(event) {
    const cabecalho = event.headers.authorization || event.headers.Authorization || '';
    const [tipo, token] = cabecalho.split(' ');
    return tipo === 'Bearer' && token ? token : null;
}

// Como a pessoa entrou, segundo o token ("otp", "oauth", "password"...).
// Só chame depois que o getUser confirmou que o token é verdadeiro.
function entrouComSenha(token) {
    try {
        const dados = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
        return (dados.amr || []).some((m) => (m && m.method ? m.method : m) === 'password');
    } catch (e) {
        return true; // token que não dá para ler não é aceito
    }
}

// Confere o token com o Supabase Auth. Retorna o usuário do Auth ou null.
// O site só tem link por e-mail e Google. Uma sessão com senha só existe se alguém
// criou a conta por fora, talvez com o e-mail de outra pessoa: não é aceita.
async function usuarioDoToken(event) {
    const token = lerToken(event);
    if (!token) return null;
    const { data, error } = await supabaseAdmin().auth.getUser(token);
    if (error) {
        // Token inválido ou vencido: 4xx. Fora disso é falha do serviço, não falta de login.
        if (error.status >= 400 && error.status < 500 && error.status !== 429) return null;
        throw error;
    }
    const usuario = data && data.user;
    if (!usuario || !usuario.email || !usuario.email_confirmed_at) return null;
    if (entrouComSenha(token)) return null;
    return usuario;
}

const CAMPOS = 'id, email, creditos, is_admin, auth_user_id';

// Busca a linha de "usuarios" do dono do token. Se for o primeiro acesso,
// liga uma conta antiga com o mesmo e-mail (preserva créditos já comprados)
// ou cria uma nova.
async function perfilDoUsuario(authUser) {
    const db = supabaseAdmin();

    let { data: perfil, error } = await db
        .from('usuarios').select(CAMPOS)
        .eq('auth_user_id', authUser.id)
        .maybeSingle();
    if (error) throw error;
    if (perfil) return perfil;

    const email = authUser.email.toLowerCase();
    const meta = authUser.user_metadata || {};

    // O e-mail foi confirmado pelo link mágico ou pelo Google, então é seguro ligar a conta antiga.
    ({ data: perfil, error } = await db
        .from('usuarios')
        .update({ auth_user_id: authUser.id })
        .ilike('email', escaparLike(email))
        .is('auth_user_id', null)
        .select(CAMPOS)
        .maybeSingle());
    if (error) throw error;
    if (perfil) return perfil;

    const novo = {
        auth_user_id: authUser.id,
        email,
        nome: cifrar(textoCurto(meta.nome || meta.full_name || meta.name, 120), 'usuarios.nome', authUser.id),
        whatsapp: cifrar(textoCurto(meta.whatsapp, 30), 'usuarios.whatsapp', authUser.id)
    };
    ({ data: perfil, error } = await db.from('usuarios').insert(novo).select(CAMPOS).single());
    if (error && error.code === '23505') {
        // Outro pedido da mesma pessoa criou o perfil neste instante: usa o que já existe.
        const { data: existente, error: erroBusca } = await db
            .from('usuarios').select(CAMPOS)
            .eq('auth_user_id', authUser.id)
            .maybeSingle();
        if (erroBusca) throw erroBusca;
        if (existente) return existente;
    }
    if (error) throw error;
    await limparDadosDoLogin(authUser);
    return perfil;
}

// Nome e WhatsApp digitados no cadastro chegam pelo login do Supabase, em texto aberto.
// Depois de guardados com criptografia, saem de lá. Se falhar, a função cifrar-antigos repete.
async function limparDadosDoLogin(authUser) {
    const { error } = await supabaseAdmin().rpc('limpar_dados_do_login', { p_auth_user_id: authUser.id });
    if (error) console.error('limpar_dados_do_login:', error.message);
}

// Impede que "_", "%" ou "*" (que o Supabase lê como "%") num e-mail virem curingas e casem com o e-mail de outra pessoa.
function escaparLike(texto) {
    return texto.replace(/[\\%_*]/g, (c) => '\\' + c);
}

function textoCurto(valor, max) {
    if (typeof valor !== 'string') return null;
    const limpo = valor.trim().slice(0, max);
    return limpo || null;
}

function ehPremium(perfil) {
    return Boolean(perfil.is_admin) || perfil.creditos >= ILIMITADO;
}

module.exports = { supabaseAdmin, usuarioDoToken, perfilDoUsuario, ehPremium };
