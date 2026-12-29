// Página de planos: cria o link de pagamento para o usuário logado.

const btnsPagamento = document.querySelectorAll('.btn-pagar');
const msgStatus = document.getElementById('msgStatus');

function travar(travado) {
    btnsPagamento.forEach((b) => { b.disabled = travado; });
}

// Volta do Mercado Pago pelo botão "voltar" do navegador: destrava os botões.
window.addEventListener('pageshow', () => {
    travar(false);
    msgStatus.textContent = '';
    if (new URLSearchParams(window.location.search).get('pagamento') === 'falha') {
        msgStatus.style.color = '#FF5555';
        msgStatus.textContent = 'O pagamento não foi concluído. Você pode tentar de novo.';
    }
});

Forja.sessao().then((s) => {
    if (!s) {
        window.location.href = 'index.html';
        return;
    }
    window.Medir?.ligar();
    window.Medir?.etapa('viu_planos');
}).catch(() => {
    msgStatus.style.color = '#FF5555';
    msgStatus.textContent = 'Serviço indisponível no momento.';
    travar(true);
});

btnsPagamento.forEach((botao) => {
    botao.addEventListener('click', async () => {
        travar(true);
        msgStatus.style.color = '#D4AF37';
        msgStatus.textContent = 'Conectando ao Mercado Pago...';

        try {
            const data = await Forja.api('criar-pagamento', {
                method: 'POST',
                body: { planoId: botao.dataset.planoId }
            });
            // Guarda o saldo de agora para o gerador saber quando o crédito novo chegou.
            try {
                const perfil = await Forja.api('perfil');
                localStorage.setItem('forjaSaldoAntes', JSON.stringify({
                    creditos: perfil.premium ? 'premium' : Number(perfil.creditos) || 0,
                    em: Date.now()
                }));
            } catch (e) { /* sem saldo guardado, o gerador usa o saldo ao voltar */ }
            window.Medir?.etapa('foi_pagar');
            msgStatus.textContent = 'Redirecionando para o pagamento...';
            window.location.href = data.link_pagamento;
        } catch (error) {
            msgStatus.style.color = '#FF5555';
            msgStatus.textContent = error.message;
            msgStatus.scrollIntoView({ block: 'center' });
            travar(false);
        }
    });
});
