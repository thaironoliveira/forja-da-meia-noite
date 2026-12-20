// Fonte única dos planos à venda. O webhook confere o valor pago contra esta tabela.

const ILIMITADO = 999999;

const PLANOS = {
    plano_1: { nome: '1 Crédito - Forja da Meia Noite', preco: 7.0, creditos: 1 },
    plano_2: { nome: '3 Créditos - Forja da Meia Noite', preco: 14.0, creditos: 3 },
    plano_3: { nome: 'Acesso Mestre (Ilimitado)', preco: 57.0, creditos: ILIMITADO }
};

module.exports = { PLANOS, ILIMITADO };
