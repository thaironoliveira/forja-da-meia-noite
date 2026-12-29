-- Forja da Meia-Noite: mapa de calor e etapas do visitante (dez/2026)
-- Rode ANTES de publicar o código. Só acrescenta; segura para rodar mais de uma vez.

-- Só totais por dia. Não há IP, aparelho, conta, horário nem texto digitado.
-- tipo 'visto': quantos aparelhos viram a parte da página (x e y ficam 0).
-- tipo 'clique': toques em cada quadradinho (12 colunas x 20 linhas) da parte.
create table if not exists public.mapa_diario (
  dia    date not null,
  pagina text not null,
  tela   text not null check (tela in ('celular', 'computador')),
  tipo   text not null check (tipo in ('visto', 'clique')),
  zona   text not null,
  x      smallint not null default 0 check (x between 0 and 11),
  y      smallint not null default 0 check (y between 0 and 19),
  total  integer not null default 0,
  primary key (dia, pagina, tela, tipo, zona, x, y)
);
alter table public.mapa_diario enable row level security;
revoke all on public.mapa_diario from public, anon, authenticated;
grant select, insert, update on public.mapa_diario to service_role;

-- Recebe um lote de um visitante. Os nomes já chegam conferidos pela função "contar".
create or replace function public.registrar_mapa(
  p_pagina text, p_tela text, p_etapas text[], p_vistos text[], p_cliques jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  -- "order by": lotes simultâneos travam as linhas na mesma ordem.
  insert into public.contagem_diaria as c (dia, evento, total)
  select (now() at time zone 'America/Sao_Paulo')::date, e, 1
    from (select distinct unnest(p_etapas) as e) s order by e
  on conflict (dia, evento) do update set total = c.total + 1;

  insert into public.mapa_diario as m (dia, pagina, tela, tipo, zona, x, y, total)
  select (now() at time zone 'America/Sao_Paulo')::date, p_pagina, p_tela, s.tipo, s.zona, s.x, s.y, s.n
    from (
      select 'visto' as tipo, v as zona, 0 as x, 0 as y, 1 as n
        from (select distinct unnest(p_vistos) as v) d
      union all
      select 'clique', q.zona, q.x, q.y, count(*)::integer
        from jsonb_to_recordset(p_cliques) as q(zona text, x integer, y integer)
       group by q.zona, q.x, q.y
    ) s order by s.tipo, s.zona, s.x, s.y
  on conflict (dia, pagina, tela, tipo, zona, x, y) do update set total = m.total + excluded.total;
$$;

-- Etapas e mapa somados no período, para o painel.
create or replace function public.mapa_do_site(p_inicio date, p_fim date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'medindo_desde', (select min(dia) from public.mapa_diario),
    'etapas', (
      select coalesce(jsonb_object_agg(evento, n), '{}'::jsonb) from (
        select evento, sum(total) as n from public.contagem_diaria
         where dia between p_inicio and p_fim group by evento) e),
    'mapa', (
      select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from (
        select pagina, tela, tipo, zona, x, y, sum(total) as total from public.mapa_diario
         where dia between p_inicio and p_fim
         group by pagina, tela, tipo, zona, x, y) m));
$$;

revoke all on function public.registrar_mapa(text, text, text[], text[], jsonb) from public, anon, authenticated;
revoke all on function public.mapa_do_site(date, date) from public, anon, authenticated;
grant execute on function public.registrar_mapa(text, text, text[], text[], jsonb) to service_role;
grant execute on function public.mapa_do_site(date, date) to service_role;
