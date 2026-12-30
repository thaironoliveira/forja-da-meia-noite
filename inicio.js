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

    // O exemplo dentro do campo vai mudando. O primeiro é o que já está no HTML.
    const EXEMPLOS = [
        campo.placeholder,
        'Ex: Maria Padilha me proteja',
        'Ex: Prosperidade no trabalho',
        'Ex: Zé Pelintra abra caminhos',
        'Ex: Amor na minha vida',
        'Ex: Tranca Ruas me proteja',
        'Ex: Saúde para minha família',
        'Ex: Maria Mulambo me guie',
        'Ex: Caminhos abertos',
        'Ex: Exu Caveira me dê força'
    ];
    let atual = 0;
    setInterval(() => {
        atual = (atual + 1) % EXEMPLOS.length;
        campo.placeholder = EXEMPLOS[atual];
    }, 2500);
})();
