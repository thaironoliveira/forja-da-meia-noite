// Topo da página inicial: a pessoa escreve a intenção aqui e o gerador já abre com o sigilo pronto.
// O texto passa pelo mesmo espaço deste navegador que o gerador usa na volta do login (forjaPendente),
// nunca pelo endereço.

(() => {
    const campo = document.getElementById('intencaoTopo');
    const aviso = document.getElementById('avisoTopo');

    document.getElementById('formTopo').addEventListener('submit', (event) => {
        event.preventDefault();
        const texto = campo.value.trim();
        // Mesma regra do gerador: as vogais saem, então precisa sobrar uma consoante.
        const letras = texto.toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '').replace(/[AEIOU]/g, '');
        if (!letras) {
            aviso.textContent = texto ? 'Use pelo menos uma consoante.' : 'Escreva sua intenção ou um nome.';
            campo.focus();
            return;
        }
        try {
            localStorage.setItem('forjaPendente', JSON.stringify({
                texto, metodo: 'tabela', cor: 'dourado', fundo: 'transparente', novo: true, em: Date.now()
            }));
        } catch (e) { /* sem espaço guardado, o gerador abre vazio */ }
        window.location.href = 'gerador.html';
    });

    campo.addEventListener('input', () => { aviso.textContent = ''; });
})();
