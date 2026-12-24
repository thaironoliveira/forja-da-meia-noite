-- Forja da Meia-Noite: dados pessoais criptografados (dez/2026)
-- Rode ANTES de publicar o código. Segura para rodar mais de uma vez.
-- Quem criptografa é o servidor (netlify/lib/cripto.js); a chave nunca vem para o banco.
-- As linhas antigas são criptografadas pela função agendada "cifrar-antigos".

-- Reconhece um sigilo já pago sem abrir o texto (HMAC com a chave do servidor).
alter table public.sigilos add column if not exists impressao text;
create index if not exists sigilos_impressao on public.sigilos (auth_user_id, impressao);

-- O nome e o WhatsApp digitados no cadastro ficam copiados, em texto aberto, em duas
-- tabelas do login do Supabase. Depois que o servidor os guarda criptografados em
-- "usuarios", esta função apaga essas cópias. Sem argumento, limpa todas as contas.
create or replace function public.limpar_dados_do_login(p_auth_user_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  update auth.identities i
     set identity_data = i.identity_data - 'nome' - 'whatsapp'
   where (p_auth_user_id is null or i.user_id = p_auth_user_id)
     and i.identity_data ?| array['nome', 'whatsapp']
     and exists (select 1 from public.usuarios p where p.auth_user_id = i.user_id);

  update auth.users u
     set raw_user_meta_data = u.raw_user_meta_data - 'nome' - 'whatsapp'
   where (p_auth_user_id is null or u.id = p_auth_user_id)
     and u.raw_user_meta_data ?| array['nome', 'whatsapp']
     and exists (select 1 from public.usuarios p where p.auth_user_id = u.id);
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

revoke all on function public.limpar_dados_do_login(uuid) from public, anon, authenticated;
grant execute on function public.limpar_dados_do_login(uuid) to service_role;
