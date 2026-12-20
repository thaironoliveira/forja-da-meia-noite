// Login e chamadas ao servidor, compartilhado pelas páginas.
// O login é feito pelo Supabase Auth (link mágico no e-mail).
// O navegador nunca decide sozinho quantos créditos alguém tem.

const Forja = (() => {
    let clientePromise;

    function cliente() {
        if (!clientePromise) {
            clientePromise = fetch('/.netlify/functions/config')
                .then((r) => {
                    if (!r.ok) throw new Error('Serviço indisponível no momento.');
                    return r.json();
                })
                .then((cfg) => window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
                    auth: { flowType: 'implicit', persistSession: true, detectSessionInUrl: true }
                }));
        }
        return clientePromise;
    }

    async function sessao() {
        const sb = await cliente();
        const { data } = await sb.auth.getSession();
        return data.session;
    }

    // Manda o link de login para o e-mail.
    async function enviarLink(email, nome, whatsapp) {
        const sb = await cliente();
        const { error } = await sb.auth.signInWithOtp({
            email,
            options: {
                emailRedirectTo: `${window.location.origin}/gerador.html`,
                data: { nome, whatsapp }
            }
        });
        if (error) throw new Error('Não foi possível enviar o link. Confira o e-mail e tente de novo.');
    }

    async function sair() {
        const sb = await cliente();
        await sb.auth.signOut();
        window.location.href = 'index.html';
    }

    // Chama uma função do Netlify com o token do usuário logado.
    async function api(nome, { method = 'GET', body } = {}) {
        const s = await sessao();
        if (!s) {
            window.location.href = 'index.html';
            throw new Error('Faça login novamente.');
        }
        const resposta = await fetch(`/.netlify/functions/${nome}`, {
            method,
            headers: {
                Authorization: `Bearer ${s.access_token}`,
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body: body ? JSON.stringify(body) : undefined
        });
        let dados = {};
        try { dados = await resposta.json(); } catch (e) { /* sem corpo */ }
        if (resposta.status === 401) {
            window.location.href = 'index.html';
        }
        if (!resposta.ok) {
            const falha = new Error(dados.erro || 'Algo deu errado. Tente novamente.');
            falha.status = resposta.status;
            throw falha;
        }
        return dados;
    }

    return { cliente, sessao, enviarLink, sair, api };
})();
