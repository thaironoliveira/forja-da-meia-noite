// Login e chamadas ao servidor, compartilhado pelas páginas.
// O login é feito pelo Supabase Auth (link mágico no e-mail).
// O navegador nunca decide sozinho quantos créditos alguém tem.

const Forja = (() => {
    let clientePromise;
    let configPromise;

    // Quando o link do e-mail venceu ou já foi usado, o Supabase volta com o erro no endereço.
    // Lido já no carregamento, antes de o cliente do Supabase mexer no endereço.
    const endereco = window.location.hash + window.location.search;
    const linkVencido = /[#&?]error_code=otp_expired\b/.test(endereco);
    // Qualquer outra falha ao entrar, como desistir na tela do Google.
    const falhaLogin = !linkVencido && /[#&?]error=/.test(endereco);

    function configuracao() {
        if (!configPromise) {
            configPromise = fetch('/.netlify/functions/config').then((r) => {
                if (!r.ok) throw new Error('Serviço indisponível no momento.');
                return r.json();
            });
            // Se falhar, a próxima tentativa busca de novo.
            configPromise.catch(() => { configPromise = null; });
        }
        return configPromise;
    }

    function cliente() {
        if (!clientePromise) {
            clientePromise = configuracao()
                .then((cfg) => window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
                    auth: { flowType: 'implicit', persistSession: true, detectSessionInUrl: true }
                }));
            clientePromise.catch(() => { clientePromise = null; });
        }
        return clientePromise;
    }

    // Fora do Brasil o login vem antes do sigilo grátis. Quem decide é o servidor, pelo país.
    // Se não der para saber, vale a regra do Brasil: criar sem login.
    async function loginAntesDeCriar() {
        try {
            return (await configuracao()).loginAntesDeCriar === true;
        } catch (e) {
            return false;
        }
    }

    async function sessao() {
        const sb = await cliente();
        const { data, error } = await sb.auth.getSession();
        // Internet falhou ao renovar o login: não é o mesmo que estar deslogado.
        if (error && error.name === 'AuthRetryableFetchError') {
            throw new Error('Não foi possível conferir seu login. Veja sua internet e tente de novo.');
        }
        return data.session;
    }

    // Manda o link de login para o e-mail.
    async function enviarLink(email, nome, whatsapp) {
        const sb = await cliente();
        const { error } = await sb.auth.signInWithOtp({
            email,
            options: {
                emailRedirectTo: `${window.location.origin}/gerador.html${volta.busca}`,
                data: { nome, whatsapp }
            }
        });
        if (error && error.status === 429) {
            throw new Error('Muitos pedidos de link seguidos. Espere alguns minutos e tente de novo.');
        }
        if (error) throw new Error('Não foi possível enviar o link. Confira o e-mail e tente de novo.');
    }

    // O Google recusa login dentro do navegador embutido de apps como Instagram e Facebook.
    function navegadorDeApp() {
        return /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|; wv\)/i.test(navigator.userAgent);
    }

    // O que o endereço leva para o gerador depois do login (o gerador põe aqui o sigilo grátis,
    // só os números e as cores, para ele aparecer mesmo se o link abrir em outro navegador).
    const volta = { busca: '' };

    // Dentro do Instagram: leva a pessoa para o navegador do celular, onde o Google funciona
    // e dá para baixar. No Android abre direto. No iPhone só o menu do app consegue, então
    // o endereço da página já fica pronto para quando ela tocar em "Abrir no navegador".
    function abrirForaDoApp() {
        const busca = new URLSearchParams(volta.busca);
        busca.set('entrar', 'google');
        const caminho = `/gerador.html?${busca}`;
        history.replaceState(null, '', caminho);
        if (/Android/i.test(navigator.userAgent)) {
            window.location.href = `intent://${window.location.host}${caminho}#Intent;scheme=https;` +
                'action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end';
        }
    }

    // Só oferece o Google se ele estiver ligado no Supabase.
    async function googleDisponivel() {
        const cfg = await configuracao();
        const r = await fetch(`${cfg.supabaseUrl}/auth/v1/settings`, { headers: { apikey: cfg.supabaseAnonKey } });
        if (!r.ok) return false;
        const { external } = await r.json();
        return Boolean(external && external.google);
    }

    async function entrarComGoogle() {
        const sb = await cliente();
        const { error } = await sb.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: `${window.location.origin}/gerador.html` }
        });
        if (error) throw new Error('Não foi possível abrir o Google. Tente pelo e-mail.');
    }

    // Tira o login deste aparelho, mesmo que o Supabase não responda.
    async function limparSessao() {
        try {
            const sb = await cliente();
            await sb.auth.signOut({ scope: 'local' });
        } catch (e) { /* limpa na mão abaixo */ }
        Object.keys(localStorage)
            .filter((k) => /^sb-.+-auth-token/.test(k))
            .forEach((k) => localStorage.removeItem(k));
    }

    async function sair() {
        await limparSessao();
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
            // Sem limpar, a página inicial veria a sessão antiga e voltaria para cá sem parar.
            await limparSessao();
            window.location.href = 'index.html';
        }
        if (!resposta.ok) {
            const falha = new Error(dados.erro || 'Algo deu errado. Tente novamente.');
            falha.status = resposta.status;
            throw falha;
        }
        return dados;
    }

    // Contagem anônima de acessos. A "visita" conta uma vez por dia em cada aparelho:
    // só a data fica guardada aqui, e o servidor recebe apenas "mais um".
    function contar(evento) {
        try {
            if (localStorage.getItem('forjaDono')) return; // o dono não conta como visita
            if (evento === 'visita') {
                const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
                if (localStorage.getItem('forjaVisita') === hoje) return;
                localStorage.setItem('forjaVisita', hoje);
            }
            fetch('/.netlify/functions/contar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ evento }),
                keepalive: true // termina mesmo se a página mudar
            }).catch(() => {});
        } catch (e) { /* contar nunca atrapalha o site */ }
    }

    // Marca este aparelho como do dono, para as visitas dele não entrarem na conta.
    function marcarDono(sim) {
        try {
            if (sim) localStorage.setItem('forjaDono', '1');
            else localStorage.removeItem('forjaDono');
        } catch (e) { /* ignora */ }
    }

    contar('visita');

    return { volta, navegadorDeApp, abrirForaDoApp, loginAntesDeCriar, contar, marcarDono, cliente, sessao, enviarLink, googleDisponivel, entrarComGoogle, linkVencido, falhaLogin, sair, api };
})();
