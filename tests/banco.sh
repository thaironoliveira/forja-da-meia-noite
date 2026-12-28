#!/bin/bash
# Testa a função cobrar_sigilo num Postgres local e vazio (nunca no banco do site).
# Uso: PGHOST=... PGUSER=... PGDATABASE=... bash tests/banco.sh
set -euo pipefail
case "${PGHOST:-}" in /*|localhost|127.0.0.1) ;; *) echo "Só roda em banco local."; exit 1;; esac
cd "$(dirname "$0")/.."
q() { psql -v ON_ERROR_STOP=1 -qAt "$@"; }
U=00000000-0000-0000-0000-000000000001
q <<SQL
create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users (id uuid primary key);
create table public.usuarios (id bigserial primary key, creditos bigint not null default 0, is_admin boolean not null default false,
  auth_user_id uuid unique references auth.users (id));
create table public.sigilos (id bigserial primary key, auth_user_id uuid not null references auth.users (id), metodo text not null,
  planeta text, cor text not null, texto text not null, svg text not null, criado_em timestamptz default now(), impressao text);
insert into auth.users values ('$U'); insert into usuarios (auth_user_id, creditos) values ('$U', 5);
SQL
q -f supabase/migrations/20261228000000_cobrar_sigilo_uma_vez.sql
q -f supabase/migrations/20261228000000_cobrar_sigilo_uma_vez.sql
cobrar() { q -c "select cobrar_sigilo('$U','$1','roda',null,'dourado','t','s')->>'situacao'"; }
estado() { q -c "select creditos || ' ' || (select count(*) from sigilos) from usuarios"; }
igual() { [ "$2" = "$3" ] && echo "ok - $1" || { echo "FALHOU - $1: $2 (esperado $3)"; exit 1; }; }

for i in $(seq 20); do cobrar mesmo & done | sort | uniq -c | xargs > /tmp/cobrar_sigilo.txt; wait
igual "20 pedidos juntos do mesmo sigilo: 1 cobrança" "$(cat /tmp/cobrar_sigilo.txt)" "1 novo 19 repetido"
igual "saldo e histórico" "$(estado)" "4 1"
for i in $(seq 10); do cobrar "d$i" & done | sort | uniq -c | xargs > /tmp/cobrar_sigilo.txt; wait
igual "10 sigilos diferentes com 4 créditos" "$(cat /tmp/cobrar_sigilo.txt)" "4 novo 6 sem_credito"
igual "saldo não fica negativo" "$(estado)" "0 5"
igual "já pago abre com saldo zero" "$(cobrar mesmo)" "repetido"
q -c "update usuarios set creditos = 1"
q -c "select cobrar_sigilo('$U','x','roda',null,'dourado','t',null)" 2>/dev/null && exit 1
igual "falha ao guardar devolve o crédito" "$(estado)" "1 5"
q -c "update usuarios set creditos = 999999"
igual "ilimitado gera" "$(cobrar ilimitado)" "novo"
igual "ilimitado não gasta" "$(estado)" "999999 6"
igual "navegador não pode chamar" "$(q -c "select has_function_privilege('anon','cobrar_sigilo(uuid,text,text,text,text,text,text)','execute') or has_function_privilege('authenticated','cobrar_sigilo(uuid,text,text,text,text,text,text)','execute')")" "f"
