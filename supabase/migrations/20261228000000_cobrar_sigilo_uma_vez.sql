-- Forja da Meia-Noite: o mesmo sigilo nunca é cobrado duas vezes (dez/2026)
-- Rode ANTES de publicar o código. Segura para rodar mais de uma vez. Não apaga nada.

-- Confere se o sigilo já foi pago, desconta 1 crédito e guarda no histórico, tudo junto.
-- A linha da pessoa fica travada até o fim: dois pedidos ao mesmo tempo entram em fila,
-- e o segundo já encontra o sigilo do primeiro. Se algo falhar, nada é cobrado.
-- Retorna { situacao: 'repetido' | 'novo' | 'sem_credito', creditos: saldo }.
create or replace function public.cobrar_sigilo(
  p_auth_user_id uuid,
  p_impressao    text,
  p_metodo       text,
  p_planeta      text,
  p_cor          text,
  p_texto        text,
  p_svg          text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creditos  bigint;
  v_ilimitado boolean;
begin
  if p_impressao is null then
    raise exception 'impressao ausente';
  end if;

  select u.creditos, (u.is_admin or u.creditos >= 999999)
    into v_creditos, v_ilimitado
    from public.usuarios u
   where u.auth_user_id = p_auth_user_id
     for update;
  if not found then
    raise exception 'usuario nao encontrado para %', p_auth_user_id;
  end if;

  if exists (select 1 from public.sigilos s
              where s.auth_user_id = p_auth_user_id and s.impressao = p_impressao) then
    return jsonb_build_object('situacao', 'repetido', 'creditos', v_creditos);
  end if;

  if not v_ilimitado then
    if v_creditos <= 0 then
      return jsonb_build_object('situacao', 'sem_credito', 'creditos', v_creditos);
    end if;
    update public.usuarios u
       set creditos = u.creditos - 1
     where u.auth_user_id = p_auth_user_id
    returning u.creditos into v_creditos;
  end if;

  insert into public.sigilos (auth_user_id, metodo, planeta, cor, texto, svg, impressao)
  values (p_auth_user_id, p_metodo, p_planeta, p_cor, p_texto, p_svg, p_impressao);

  return jsonb_build_object('situacao', 'novo', 'creditos', v_creditos);
end;
$$;

revoke all on function public.cobrar_sigilo(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.cobrar_sigilo(uuid, text, text, text, text, text, text) to service_role;
