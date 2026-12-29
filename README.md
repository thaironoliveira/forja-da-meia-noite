# Forja da Meia-Noite

Site para criação de sigilos. A Tabela Quadrada é grátis; a Roda Numérica e o download em SVG usam créditos Premium, vendidos pelo Mercado Pago.

## Como funciona

- **Site:** HTML, CSS e JS puros, hospedados no Netlify.
- **Login:** Supabase Auth com link mágico no e-mail (sem senha) ou Google. O botão do Google só aparece quando ele está ligado no Supabase, e, no navegador embutido de apps como o Instagram, onde o Google não aceita login, leva a pessoa para o navegador do celular. No Brasil, sem login dá para criar e ver o sigilo grátis (fora do Brasil o login vem antes, conforme `netlify/lib/pais.js`); baixar e usar o Premium pedem login.
- **Servidor:** funções do Netlify em `netlify/functions/`, com código compartilhado em `netlify/lib/`.
  - `config`: entrega a URL e a chave pública (anon) do Supabase ao navegador.
  - `perfil`: créditos e status do usuário logado.
  - `gerar-sigilo`: desconta 1 crédito e devolve o sigilo Premium em SVG.
  - `cifrar-antigos`: roda de hora em hora e criptografa o que ainda estiver em texto aberto.
  - `contar`: soma 1 no total de visitas ou de sigilos grátis do dia, sem guardar quem foi. Acessos de fora do Brasil (quase sempre robôs) somam só em `visita_de_fora`.
  - `contar` também recebe o mapa de calor (`medir.js`): partes vistas, posição dos toques e etapas, sempre como total do dia. Os nomes aceitos ficam em `netlify/lib/mapa.js`, iguais aos atributos `data-secao` e `data-mapa` do HTML. Ao mudar um botão ou uma parte de lugar, leve o atributo junto; ao criar um novo, acrescente o nome lá.
  - `painel`: números do site e lista de contas, só para quem tem `is_admin` no banco (página `painel.html`).
  - `criar-pagamento`: cria o link do Mercado Pago.
  - `processar-pagamento`: webhook do Mercado Pago (confere o pagamento na API do Mercado Pago, crédito uma vez só).
- **Banco:** Supabase, tabelas `usuarios`, `pagamentos`, `sigilos`, `contagem_diaria` e `mapa_diario`. As tabelas ficam fechadas para o navegador; só o servidor acessa.
- **Criptografia:** nome, WhatsApp, intenções e sigilos são gravados com AES-256-GCM (`netlify/lib/cripto.js`). A chave `CHAVE_DADOS` fica só no Netlify. **Guarde uma cópia em lugar seguro e não a troque: sem ela esses dados não podem ser recuperados.** O e-mail continua legível porque o login do Supabase precisa dele. Voltar o site para uma versão anterior à criptografia faz o histórico parar de abrir.

## Colocar no ar

1. **Supabase**
   - Reative o projeto se estiver pausado.
   - Rode os arquivos de `supabase/migrations/` no SQL Editor, na ordem do nome.
   - Para virar admin, rode a linha do fim do primeiro arquivo com o seu e-mail.
   - Em Authentication > URL Configuration, ponha a URL do site em **Site URL** e `https://SEU-SITE/**` em **Redirect URLs**.
   - Em Authentication > Email Templates, cole `supabase/templates/confirmar-cadastro.html` em **Confirm signup** e `supabase/templates/link-de-acesso.html` em **Magic Link**. O assunto de cada um está no comentário do topo do arquivo.
   - Para o login com Google: no Google Cloud, crie um cliente OAuth do tipo **Web application** com a URI de redirecionamento `https://SEU-PROJETO.supabase.co/auth/v1/callback`, publique o app (External, In production) e cole o Client ID e o Client Secret em Authentication > Sign In / Providers > Google.
2. **Netlify** > Site configuration > Environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (chave pública "anon"/"publishable")
   - `SUPABASE_SERVICE_KEY` (chave "service_role"; nunca vai para o navegador)
   - `MERCADO_PAGO_ACCESS_TOKEN`
   - `MERCADO_PAGO_WEBHOOK_SECRET` (Mercado Pago > Suas integrações > Webhooks > "Assinatura secreta")
   - `CHAVE_DADOS` (32 bytes em base64; gere com `openssl rand -base64 32`, a mesma em todos os contextos)
   - `SITE_URL` (opcional; se ficar vazio usa a URL do Netlify)
   - Depois de criar ou mudar uma variável, faça um novo deploy: as funções só leem as variáveis no deploy.
3. **Mercado Pago:** em Webhooks, cadastre `https://SEU-SITE/.netlify/functions/processar-pagamento` com o evento **Pagamentos**.

## Testes

```
npm install
npm test
```
