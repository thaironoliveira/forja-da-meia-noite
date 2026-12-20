-- Forja da Meia-Noite: migração de segurança (dez/2026)
-- Rode no SQL Editor do Supabase DEPOIS de reativar o projeto.
-- É segura para rodar mais de uma vez.

-- 1. Liga cada linha de "usuarios" a uma conta real do Supabase Auth.
alter table public.usuarios
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null,
  add column if not exists is_admin boolean not null default false;

-- Créditos nunca nulos (evita NULL + 3 = NULL).
update public.usuarios set creditos = 0 where creditos is null;
alter table public.usuarios alter column creditos set default 0, alter column creditos set not null;

-- Um e-mail por usuário (necessário para ligar contas antigas sem ambiguidade).
create unique index if not exists usuarios_email_unico on public.usuarios (lower(email));

-- 2. Registro de pagamentos: cada pagamento do Mercado Pago credita uma vez só.
create table if not exists public.pagamentos (
  payment_id   text primary key,
  auth_user_id uuid not null references auth.users (id),
  plano_id     text not null,
  creditos     integer not null,
  valor        numeric(10, 2) not null,
  criado_em    timestamptz not null default now()
);

-- 3. Ninguém acessa essas tabelas direto do navegador.
--    Só as funções do Netlify (com a service key) leem e escrevem.
alter table public.usuarios   enable row level security;
alter table public.pagamentos enable row level security;
revoke all on public.usuarios   from anon, authenticated;
revoke all on public.pagamentos from anon, authenticated;

-- 4. Gasta 1 crédito de forma atômica (sem corrida entre dois cliques).
--    Retorna o saldo novo, ou NULL se não havia crédito.
--    Admin e plano ilimitado (>= 999999) não gastam.
create or replace function public.gastar_credito(p_auth_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creditos integer;
begin
  update usuarios
     set creditos = creditos - 1
   where auth_user_id = p_auth_user_id
     and is_admin = false
     and creditos > 0
     and creditos < 999999
  returning creditos into v_creditos;

  if found then
    return v_creditos;
  end if;

  select creditos into v_creditos
    from usuarios
   where auth_user_id = p_auth_user_id
     and (is_admin or creditos >= 999999);

  return v_creditos; -- NULL quando não tem crédito
end;
$$;

-- 5. Credita um pagamento aprovado uma única vez.
--    Retorna true se creditou agora, false se já tinha sido creditado.
create or replace function public.creditar_pagamento(
  p_payment_id   text,
  p_auth_user_id uuid,
  p_plano_id     text,
  p_creditos     integer,
  p_valor        numeric
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into pagamentos (payment_id, auth_user_id, plano_id, creditos, valor)
  values (p_payment_id, p_auth_user_id, p_plano_id, p_creditos, p_valor)
  on conflict (payment_id) do nothing;

  if not found then
    return false;
  end if;

  update usuarios
     set creditos = case
           when p_creditos >= 999999 or creditos >= 999999 then 999999
           else coalesce(creditos, 0) + p_creditos
         end
   where auth_user_id = p_auth_user_id;

  if not found then
    raise exception 'usuario nao encontrado para %', p_auth_user_id;
  end if;

  return true;
end;
$$;

revoke all on function public.gastar_credito(uuid) from public, anon, authenticated;
revoke all on function public.creditar_pagamento(text, uuid, text, integer, numeric) from public, anon, authenticated;
grant execute on function public.gastar_credito(uuid) to service_role;
grant execute on function public.creditar_pagamento(text, uuid, text, integer, numeric) to service_role;

-- 6. Para se marcar como admin (troque pelo seu e-mail e rode uma vez):
-- update public.usuarios set is_admin = true where lower(email) = lower('SEU_EMAIL_AQUI');
