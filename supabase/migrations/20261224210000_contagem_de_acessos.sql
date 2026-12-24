-- Forja da Meia-Noite: contagem de acessos e números do painel do dono (dez/2026)
-- Rode ANTES de publicar o código. Segura para rodar mais de uma vez.

-- 1. Contagem anônima: só totais por dia. Não há IP, aparelho, e-mail nem horário.
create table if not exists public.contagem_diaria (
  dia    date not null,
  evento text not null,
  total  integer not null default 0,
  primary key (dia, evento)
);
alter table public.contagem_diaria enable row level security;
revoke all on public.contagem_diaria from anon, authenticated;

-- Soma 1 no evento recebido, no dia de Brasília.
create or replace function public.contar_acesso(p_evento text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.contagem_diaria as c (dia, evento, total)
  values ((now() at time zone 'America/Sao_Paulo')::date, p_evento, 1)
  on conflict (dia, evento) do update set total = c.total + 1;
$$;

-- 2. Tudo que o painel mostra, em uma consulta. A conta do dono fica fora das contagens
--    de contas e sigilos. Não devolve nome, WhatsApp, intenções nem desenhos.
create or replace function public.painel_do_dono(p_dias integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with hoje as (
    select (now() at time zone 'America/Sao_Paulo')::date as d
  ), dias as (
    select g::date as dia
      from hoje, generate_series(hoje.d - (least(greatest(p_dias, 1), 90) - 1), hoje.d, interval '1 day') g
  ), clientes as (
    select u.auth_user_id, u.email, u.creditos, a.created_at,
           greatest(
             a.last_sign_in_at,
             (select max(s.refreshed_at) at time zone 'UTC' from auth.sessions s where s.user_id = a.id)
           ) as ultimo_acesso
      from public.usuarios u
      join auth.users a on a.id = u.auth_user_id
     where not u.is_admin
  ), contagem as (
    select dia,
           coalesce(max(total) filter (where evento = 'visita'), 0) as visitas,
           coalesce(max(total) filter (where evento = 'sigilo_gratis'), 0) as gratis
      from public.contagem_diaria group by dia
  ), novas as (
    select (created_at at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
      from clientes group by 1
  ), premium as (
    select (s.criado_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
      from public.sigilos s join clientes c using (auth_user_id) group by 1
  ), vendas as (
    select (criado_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n, sum(valor) as valor
      from public.pagamentos group by 1
  )
  select jsonb_build_object(
    'contando_desde', (select min(dia) from public.contagem_diaria),
    'dias', (
      select jsonb_agg(jsonb_build_object(
               'dia', d.dia,
               'visitas', coalesce(c.visitas, 0),
               'contas', coalesce(n.n, 0),
               'gratis', coalesce(c.gratis, 0),
               'premium', coalesce(p.n, 0),
               'vendas', coalesce(v.n, 0),
               'valor', coalesce(v.valor, 0)) order by d.dia)
        from dias d
        left join contagem c using (dia)
        left join novas n using (dia)
        left join premium p using (dia)
        left join vendas v using (dia)),
    'total_contas', (select count(*) from clientes),
    'contas', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.ultimo_acesso desc nulls last), '[]'::jsonb)
        from (
          select c.email, c.created_at as criada_em, c.ultimo_acesso,
                 (select count(*) from public.sigilos s where s.auth_user_id = c.auth_user_id) as premium,
                 (select coalesce(sum(g.valor), 0) from public.pagamentos g where g.auth_user_id = c.auth_user_id) as gasto
            from clientes c
           order by c.ultimo_acesso desc nulls last
           limit 100
        ) x)
  );
$$;

revoke all on function public.contar_acesso(text) from public, anon, authenticated;
revoke all on function public.painel_do_dono(integer) from public, anon, authenticated;
grant execute on function public.contar_acesso(text) to service_role;
grant execute on function public.painel_do_dono(integer) to service_role;
