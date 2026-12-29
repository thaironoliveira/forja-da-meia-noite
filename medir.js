// Mede, de forma anônima, até onde as pessoas chegam e onde tocam, para o mapa de calor do painel.
// Manda só "mais um": nome da parte da página e posição do toque. Nunca o que foi digitado,
// quem é a pessoa ou qual é o aparelho. As datas do que já foi contado ficam só neste navegador.

window.Medir = (() => {
    const COLUNAS = 12, LINHAS = 20; // iguais às de netlify/lib/mapa.js
    const MAX_CLIQUES = 60; // por página aberta
    const CHAVE = 'forjaMedido';
    const pagina = document.body.dataset.pagina;
    const tela = window.innerWidth < 700 ? 'celular' : 'computador';

    let ligado = false;
    let temporizador;
    let totalCliques = 0;
    let ultimoClique = null;
    let fila = { etapas: [], vistos: [], cliques: [] };

    function ehDono() {
        try { return Boolean(localStorage.getItem('forjaDono')); } catch (e) { return true; }
    }

    // Cada etapa e cada parte vista contam uma vez por dia em cada aparelho.
    function primeiraVezHoje(nome) {
        try {
            const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
            let feito = JSON.parse(localStorage.getItem(CHAVE) || 'null');
            if (!feito || feito.dia !== hoje) feito = { dia: hoje, itens: [] };
            if (feito.itens.includes(nome)) return false;
            feito.itens.push(nome);
            localStorage.setItem(CHAVE, JSON.stringify(feito));
            return true;
        } catch (e) { return false; }
    }

    function enviar() {
        clearTimeout(temporizador);
        temporizador = undefined;
        if (!ligado || ehDono()) return;
        const novos = (lista, tipo) => lista.filter((n) => primeiraVezHoje(`${tipo}:${n}`));
        const lote = {
            evento: 'mapa', pagina, tela,
            etapas: novos(fila.etapas, 'etapa'),
            vistos: novos(fila.vistos, pagina),
            cliques: fila.cliques
        };
        fila = { etapas: [], vistos: [], cliques: [] };
        if (!lote.etapas.length && !lote.vistos.length && !lote.cliques.length) return;
        fetch('/.netlify/functions/contar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(lote),
            keepalive: true // termina mesmo se a página mudar
        }).catch(() => {});
    }

    // Junta alguns segundos em um pedido só.
    function agendar() {
        if (ligado && !temporizador) temporizador = setTimeout(enviar, 4000);
    }

    function etapa(nome) {
        fila.etapas.push(nome);
        agendar();
    }

    function visto(nome) {
        fila.vistos.push(nome);
        if (pagina === 'inicio' && nome === 'entrar') fila.etapas.push('viu_entrar');
        agendar();
    }

    function aoClicar(event) {
        const zona = event.target.closest('[data-mapa], [data-secao]');
        if (!zona || totalCliques >= MAX_CLIQUES) return;
        // Tocar num rótulo gera um segundo clique no campo, e o teclado gera clique sem posição.
        if (event.detail === 0 || (!event.clientX && !event.clientY)) return;
        const u = ultimoClique;
        if (u && event.timeStamp - u.t < 50 && u.x === event.clientX && u.y === event.clientY) return;
        ultimoClique = { t: event.timeStamp, x: event.clientX, y: event.clientY };

        const r = zona.getBoundingClientRect();
        const casa = (pos, tamanho, casas) => Math.max(0, Math.min(casas - 1, Math.floor((pos / tamanho) * casas)));
        totalCliques++;
        fila.cliques.push({
            zona: zona.dataset.mapa || zona.dataset.secao,
            x: casa(event.clientX - r.left, r.width, COLUNAS),
            y: casa(event.clientY - r.top, r.height, LINHAS)
        });
        agendar();
    }

    // "Viu" é ter metade da parte na tela (ou a parte ocupar metade da tela) por meio segundo.
    function observarSecoes() {
        if (!window.IntersectionObserver) return;
        const esperas = new Map();
        const obs = new IntersectionObserver((entradas) => entradas.forEach((e) => {
            const nome = e.target.dataset.secao;
            const naTela = e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight / 2;
            if (naTela && !esperas.has(nome)) {
                esperas.set(nome, setTimeout(() => { obs.unobserve(e.target); visto(nome); }, 500));
            } else if (!naTela) {
                clearTimeout(esperas.get(nome));
                esperas.delete(nome);
            }
        }), { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1] });
        document.querySelectorAll('[data-secao]').forEach((s) => obs.observe(s));
    }

    // Começa a medir. O gerador e os planos chamam depois de confirmar o login,
    // para não contar quem só passa por eles e volta para o início.
    function ligar() {
        if (ligado || !pagina) return;
        ligado = true;
        visto('pagina');
        observarSecoes();
        document.addEventListener('click', aoClicar, true);
        setTimeout(() => { if (!document.hidden) etapa('ficou_10s'); }, 10000);
        document.addEventListener('visibilitychange', () => { if (document.hidden) enviar(); });
        window.addEventListener('pagehide', enviar);
    }

    // No início, quem já tem login vai direto para o gerador e não entra na medição.
    try {
        const temLogin = Object.keys(localStorage).some((k) => /^sb-.+-auth-token/.test(k));
        if (pagina === 'inicio' && !temLogin) ligar();
    } catch (e) { /* medir nunca atrapalha o site */ }

    return { ligar, etapa };
})();
