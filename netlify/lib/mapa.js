// O que o site mede: etapas do visitante e partes de cada página.
// Só estes nomes são aceitos, e são os mesmos dos atributos data-secao e data-mapa no HTML.

const ETAPAS = [
    ['visita', 'Abriu o site'],
    ['ficou_10s', 'Ficou mais de 10 segundos'],
    ['abriu_gerador', 'Abriu o gerador'],
    ['forjou', 'Forjou um sigilo'],
    ['quis_baixar', 'Tocou em baixar sem ter entrado'],
    ['comecou_entrar', 'Começou o login'],
    ['pediu_entrar', 'Pediu o link ou usou o Google'],
    ['entrou', 'Entrou na conta'],
    ['baixou', 'Baixou o PNG'],
    ['viu_planos', 'Abriu a página de planos'],
    ['foi_pagar', 'Foi para o Mercado Pago']
];

// secoes: partes da página, na ordem (contam quem viu e também os toques).
// itens: botões e áreas menores dentro delas. "*" marca o que NÃO é botão:
// toques ali mostram que a pessoa esperava que fosse.
const PAGINAS = {
    inicio: {
        nome: 'Página inicial', arquivo: 'index.html',
        secoes: { topo: 'Título e botão do topo', como_funciona: 'Como funciona', estilos: 'Três estilos', planos: 'Planos', entrar: 'Entrar' },
        itens: {
            exemplo_topo: 'Sigilo de exemplo do topo*', campo_topo: 'Campo da intenção no topo', botao_topo: 'Botão "Ver meu sigilo grátis"', exemplo_tabela: 'Exemplo da Tabela Quadrada*',
            exemplo_roda: 'Exemplo da Roda Numérica*', exemplo_selo: 'Exemplo do Selo Planetário*',
            plano_7: 'Plano de R$ 7*', plano_14: 'Plano de R$ 14*', plano_57: 'Plano de R$ 57*',
            google: 'Botão "Entrar com Google"', campo_nome: 'Campo do nome', campo_email: 'Campo do e-mail',
            campo_whatsapp: 'Campo do WhatsApp', botao_link: 'Botão "Receber link de acesso"'
        }
    },
    gerador: {
        nome: 'Gerador', arquivo: 'gerador.html',
        secoes: { conta: 'Status e créditos', aviso: 'Aviso', intencao: 'Campo da intenção', estilo: 'Escolha do estilo', cor: 'Cor do traço', fundo: 'Fundo da imagem', resultado: 'Seu sigilo' },
        itens: {
            ja_tenho_conta: 'Botão "Já tenho conta"', comprar: 'Botão "Comprar créditos"', estilo_tabela: 'Estilo Tabela Quadrada', estilo_roda: 'Estilo Roda Numérica',
            estilo_selo: 'Estilo Selo Planetário', planetas: 'Escolha do planeta', forjar: 'Botão "Forjar Sigilo"',
            desbloquear: 'Botão de desbloquear', baixar_png: 'Botão "Baixar PNG"', baixar_svg: 'Botão "Baixar SVG"',
            ver_planos: 'Botão "Ver Planos de Upgrade"', google: 'Login: "Entrar com Google"', campo_email: 'Login: campo do e-mail',
            campo_whatsapp: 'Login: campo do WhatsApp', botao_link: 'Login: "Receber link de acesso"'
        }
    },
    planos: {
        nome: 'Planos', arquivo: 'pagamento.html',
        secoes: { plano_1: 'Iniciado (R$ 7)', plano_2: 'Aprendiz (R$ 14)', plano_3: 'Mestre Forjador (R$ 57)' },
        itens: { comprar_1: 'Botão "Comprar 1 Crédito"', comprar_2: 'Botão "Comprar 3 Créditos"', comprar_3: 'Botão "Tornar-se Mestre"', voltar: 'Voltar ao gerador' }
    }
};

const COLUNAS = 12;
const LINHAS = 20;
const MAX_CLIQUES = 60;
const NOMES_ETAPAS = ETAPAS.map(([id]) => id).filter((id) => id !== 'visita') // a visita tem contagem própria
    .concat('viu_entrar'); // etapa antiga: páginas abertas antes da mudança ainda mandam

const tem = (objeto, chave) => typeof chave === 'string' && Object.hasOwn(objeto, chave);
const inteiro = (v, limite) => Number.isInteger(v) && v >= 0 && v < limite;

// Confere o lote enviado pelo navegador. Devolve null se algo não for conhecido.
function lerLote(corpo) {
    const { pagina, tela, etapas = [], vistos = [], cliques = [] } = corpo;
    if (!tem(PAGINAS, pagina) || !['celular', 'computador'].includes(tela)) return null;
    if (![etapas, vistos, cliques].every(Array.isArray)) return null;
    const { secoes, itens } = PAGINAS[pagina];
    if (!etapas.every((e) => NOMES_ETAPAS.includes(e))) return null;
    // "pagina" é a página aberta: a base da porcentagem de quem viu cada parte.
    if (!vistos.every((v) => v === 'pagina' || tem(secoes, v))) return null;
    if (cliques.length > MAX_CLIQUES) return null;
    const cliqueValido = (c) => c && (tem(secoes, c.zona) || tem(itens, c.zona)) && inteiro(c.x, COLUNAS) && inteiro(c.y, LINHAS);
    if (!cliques.every(cliqueValido)) return null;
    if (!etapas.length && !vistos.length && !cliques.length) return null;
    return {
        p_pagina: pagina, p_tela: tela,
        p_etapas: [...new Set(etapas)], p_vistos: [...new Set(vistos)],
        p_cliques: cliques.map(({ zona, x, y }) => ({ zona, x, y }))
    };
}

module.exports = { ETAPAS, PAGINAS, COLUNAS, LINHAS, lerLote };
