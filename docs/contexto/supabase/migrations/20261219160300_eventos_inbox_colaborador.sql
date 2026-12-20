create or replace function public.external_sync_colaborador(
  p_dp_colaborador_id text,
  p_email text,
  p_full_name text,
  p_phone_e164 text,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fone text;
begin
  if p_dp_colaborador_id is null or length(btrim(p_dp_colaborador_id)) = 0 then
    return;
  end if;
  if p_email is null or length(btrim(p_email)) = 0 then
    return;
  end if;
  if to_regclass('public.external_collaborators') is null then
    return;
  end if;

  -- Regra do dono do dado: sem telefone o destinatario e pulado, nunca inferido
  -- do e-mail. 10/11 digitos (DDD + numero) recebem o DDI 55; fora de 12..15 fica nulo.
  v_fone := nullif(regexp_replace(coalesce(p_phone_e164, ''), '[^0-9]', '', 'g'), '');
  if v_fone is not null and length(v_fone) in (10, 11) then
    v_fone := '55' || v_fone;
  end if;
  if v_fone is not null and v_fone !~ '^[0-9]{12,15}$' then
    v_fone := null;
  end if;

  -- E-mail ja usado por OUTRO colaborador (unique em lower(email)): mantem o e-mail
  -- que ja estava naquela linha em vez de quebrar o lote inteiro do evento.
  begin
    insert into public.external_collaborators as c
      (dp_colaborador_id, email, full_name, phone_e164, active, source, synced_at, updated_at)
    values
      (btrim(p_dp_colaborador_id), lower(btrim(p_email)), p_full_name, v_fone,
       coalesce(p_active, true), 'departamento_pessoal', now(), now())
    on conflict (dp_colaborador_id) do update set
      email      = coalesce(excluded.email, c.email),
      full_name  = coalesce(excluded.full_name, c.full_name),
      -- telefone nunca e apagado por evento que veio sem ele (o recorte publico do
      -- DP nao leva telefone; o numero, quando existir, foi cadastrado por outra via)
      phone_e164 = coalesce(excluded.phone_e164, c.phone_e164),
      active     = excluded.active,
      synced_at  = now(),
      updated_at = now();
  exception when unique_violation then
    raise warning 'external_sync_colaborador: email % ja pertence a outro colaborador (dp=%)',
      lower(btrim(p_email)), p_dp_colaborador_id;
  end;
end;
$$

revoke all on function public.external_sync_colaborador(text, text, text, text, boolean)
  from public, anon, authenticated

grant execute on function public.external_sync_colaborador(text, text, text, text, boolean)
  to service_role

create or replace function public.eventos_aplicar_efeito_colaborador(
  p_tipo text,
  p_ids jsonb,
  p_dados jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids jsonb := coalesce(p_ids, '{}'::jsonb);
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_dp text;
  v_email text;
  v_nome text;
  v_fone text;
begin
  if p_tipo not in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado') then
    return;
  end if;

  v_dp := nullif(btrim(coalesce(v_ids ->> 'dp_colaborador_id', v_dados ->> 'colaborador_id', '')), '');
  v_email := nullif(btrim(coalesce(v_dados ->> 'email_corporativo', '')), '');
  if v_dp is null or v_email is null then
    return;  -- evento sem dado suficiente: a caixa fica, o efeito nao age
  end if;

  v_nome := coalesce(
    nullif(btrim(coalesce(v_dados ->> 'nome_social', '')), ''),
    nullif(btrim(coalesce(v_dados ->> 'nome', '')), '')
  );
  v_fone := coalesce(
    v_dados ->> 'telefone', v_dados ->> 'phone', v_dados ->> 'whatsapp',
    v_dados ->> 'celular', v_dados ->> 'telefone_celular'
  );

  perform public.external_sync_colaborador(v_dp, v_email, v_nome, v_fone, p_tipo <> 'colaborador.desligado');
end;
$$

revoke all on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb)
  from public, anon, authenticated

grant execute on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb)
  to service_role

create or replace function public.evento_inbox_efeito_colaborador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.eventos_aplicar_efeito_colaborador(new.tipo, new.ids, new.dados);
  exception when others then
    -- A caixa e a fonte da verdade: falha de efeito vira aviso e o evento pode ser
    -- reaplicado por `eventos_reaplicar_colaboradores` (ou pelo proximo replay).
    raise warning 'evento_inbox_efeito_colaborador: % falhou para %: %',
      new.tipo, new.evento_id, sqlerrm;
  end;
  return new;
end;
$$

revoke all on function public.evento_inbox_efeito_colaborador() from public, anon, authenticated

grant execute on function public.evento_inbox_efeito_colaborador() to service_role

drop trigger if exists evento_inbox_colaborador on public.evento_inbox

create trigger evento_inbox_colaborador
  after insert on public.evento_inbox
  for each row execute function public.evento_inbox_efeito_colaborador()

create or replace function public.eventos_reaplicar_colaboradores(p_limite int default 500)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select tipo, ids, dados
      from public.evento_inbox
     where tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado')
     order by recebido_em desc
     limit greatest(1, least(coalesce(p_limite, 500), 5000))
  loop
    perform public.eventos_aplicar_efeito_colaborador(r.tipo, r.ids, r.dados);
    n := n + 1;
  end loop;
  return n;
end;
$$

revoke all on function public.eventos_reaplicar_colaboradores(int) from public, anon, authenticated

grant execute on function public.eventos_reaplicar_colaboradores(int) to service_role

comment on trigger evento_inbox_colaborador on public.evento_inbox is
  'Efeito do Zapp na malha de eventos: alimenta o espelho de colaboradores a partir do evento do DP. A borda (eventos-inbox) fica igual ao kit promo-tarefas.'
