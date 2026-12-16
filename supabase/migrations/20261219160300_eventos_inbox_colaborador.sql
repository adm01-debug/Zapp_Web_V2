-- 20261219160300_eventos_inbox_colaborador (renumerada de 20261215021300 em 16/12/2026: versao maior que as ja aplicadas)
--
-- Efeito do Zapp na caixa de entrada da malha de eventos: manter o ESPELHO de
-- colaboradores (`external_collaborators`) atualizado. O DP V3 e o dono do dado;
-- o Zapp guarda espelho e so com ele preenchido o aviso a colaborador tem destino
-- no WhatsApp (TAREFA do coordenador, mural 14/12 22:57).
--
-- Onde o efeito mora, e por que: `supabase/functions/eventos-inbox/` e pasta do kit
-- promo-tarefas entregue por vendor-sync, e `scripts/check-promo-tarefas.mjs`
-- reprova edicao local dela. A borda fica identica ao kit (0.19.6) e o efeito vira
-- GATILHO na caixa — vale para qualquer gravador: edge do kit, replay e SQL manual.
--
-- Regras herdadas do contrato do kit:
--  - so `colaborador.criado|atualizado|desligado` agem; outro tipo grava e para;
--  - `evento_inbox.evento_id` e PK, entao reentrega nao chega ao gatilho (dedup);
--  - upsert por `dp_colaborador_id` = idempotente, replay nao duplica;
--  - o espelho tolera a ausencia de `external_collaborators` (nasce na migration do
--    canal de envio, ordem nao garantida): sem a tabela o efeito e ignorado e a
--    caixa continua gravada; `eventos_reaplicar_colaboradores` recupera depois;
--  - falha do efeito NAO derruba a caixa (raise warning): o evento fica registrado
--    e pode ser reaplicado, em vez de o emissor reenviar para sempre;
--  - dado pessoal: entram nome, e-mail e telefone do recorte publico do DP. CPF,
--    salario, endereco, conta e PIX nao vem no recorte e nunca sao inferidos aqui.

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
$$;
revoke all on function public.external_sync_colaborador(text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.external_sync_colaborador(text, text, text, text, boolean)
  to service_role;

-- Traducao unica envelope -> linha do espelho. Usada pelo gatilho e pelo replay.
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
$$;
revoke all on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.eventos_aplicar_efeito_colaborador(text, jsonb, jsonb)
  to service_role;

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
$$;
revoke all on function public.evento_inbox_efeito_colaborador() from public, anon, authenticated;
grant execute on function public.evento_inbox_efeito_colaborador() to service_role;

drop trigger if exists evento_inbox_colaborador on public.evento_inbox;
create trigger evento_inbox_colaborador
  after insert on public.evento_inbox
  for each row execute function public.evento_inbox_efeito_colaborador();

-- Replay manual: reaplica o efeito dos eventos de colaborador ja gravados, para
-- quando o espelho nasceu depois da caixa ou quando um efeito falhou. Nao republica
-- nada; so age sobre `evento_inbox`.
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
$$;
revoke all on function public.eventos_reaplicar_colaboradores(int) from public, anon, authenticated;
grant execute on function public.eventos_reaplicar_colaboradores(int) to service_role;

comment on trigger evento_inbox_colaborador on public.evento_inbox is
  'Efeito do Zapp na malha de eventos: alimenta o espelho de colaboradores a partir do evento do DP. A borda (eventos-inbox) fica igual ao kit promo-tarefas.';
