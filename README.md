# Forja da Meia-Noite

Site para criação de sigilos. A Tabela Quadrada é grátis; a Roda Numérica e o download em SVG usam créditos Premium, vendidos pelo Mercado Pago.

## Como funciona

- **Site:** HTML, CSS e JS puros, hospedados no Netlify.
- **Login:** Supabase Auth com link mágico no e-mail (sem senha) ou Google. O botão do Google só aparece quando ele está ligado no Supabase, e fica escondido no navegador embutido de apps como o Instagram, onde o Google não aceita login.
- **Servidor:** funções do Netlify em `netlify/functions/`, com código compartilhado em `netlify/lib/`.
  - `config`: entrega a URL e a chave pública (anon) do Supabase ao navegador.
  - `perfil`: créditos e status do usuário logado.
  - `gerar-sigilo`: desconta 1 crédito e devolve o sigilo Premium em SVG.
  - `criar-pagamento`: cria o link do Mercado Pago.
  - `processar-pagamento`: webhook do Mercado Pago (confere o pagamento na API do Mercado Pago, crédito uma vez só).
- **Banco:** Supabase, tabelas `usuarios` e `pagamentos`. As tabelas ficam fechadas para o navegador; só o servidor acessa.

## Colocar no ar

1. **Supabase**
   - Reative o projeto se estiver pausado.
   - Rode os arquivos de `supabase/migrations/` no SQL Editor, na ordem do nome.
   - Para virar admin, rode a linha do fim do primeiro arquivo com o seu e-mail.
   - Em Authentication > URL Configuration, ponha a URL do site em **Site URL** e `https://SEU-SITE/gerador.html` em **Redirect URLs**.
   - Em Authentication > Email Templates, cole `supabase/templates/confirmar-cadastro.html` em **Confirm signup** e `supabase/templates/link-de-acesso.html` em **Magic Link**. O assunto de cada um está no comentário do topo do arquivo.
   - Para o login com Google: no Google Cloud, crie um cliente OAuth do tipo **Web application** com a URI de redirecionamento `https://SEU-PROJETO.supabase.co/auth/v1/callback`, publique o app (External, In production) e cole o Client ID e o Client Secret em Authentication > Sign In / Providers > Google.
2. **Netlify** > Site configuration > Environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (chave pública "anon"/"publishable")
   - `SUPABASE_SERVICE_KEY` (chave "service_role"; nunca vai para o navegador)
   - `MERCADO_PAGO_ACCESS_TOKEN`
   - `MERCADO_PAGO_WEBHOOK_SECRET` (Mercado Pago > Suas integrações > Webhooks > "Assinatura secreta")
   - `SITE_URL` (opcional; se ficar vazio usa a URL do Netlify)
   - Depois de criar ou mudar uma variável, faça um novo deploy: as funções só leem as variáveis no deploy.
3. **Mercado Pago:** em Webhooks, cadastre `https://SEU-SITE/.netlify/functions/processar-pagamento` com o evento **Pagamentos**.

## Testes

```
npm install
npm test
```
