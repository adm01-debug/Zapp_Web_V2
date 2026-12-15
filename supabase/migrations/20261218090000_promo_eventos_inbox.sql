-- Caixa de entrada da malha de eventos do ecossistema Promo (kit promo-tarefas 0.19.1,
-- `sql/promo_eventos_modelo.sql` secao 3) + o efeito que o Zapp precisa: alimentar o
-- espelho de colaboradores.
--
-- Por que: o DP V3 publica `colaborador.criado/atualizado/desligado` e o coordenador do
-- ecossistema pediu (mural 14/12 22:57) a porta de entrada de cada consumidor. O Zapp e
-- consumidor: o aviso a colaborador depende de `external_collaborators` (dono do dado: DP),
-- e ate agora o espelho so seria preenchido a mao.
--
-- Escopo: so o RECEBEDOR. `outbox`, `outbox_entregas`, `evento_destinos`, o despachante e
-- as RPCs de reenfileirar ficam fora: o Zapp consome evento nesta etapa, nao emite.
--
-- Dedup: `evento_inbox` tem PK `evento_id`; `eventos_receber` devolve true (novo) ou
-- false (repetido) e a edge responde 200 nos dois casos, sem reaplicar efeito.

create table if not exists public.evento_inbox (
  evento_id     uuid primary key,                      -- trava contra duplicata
  tipo          text not null,
  origem        text,
  ocorrido_em   timestamptz,
  ids           jsonb not null default '{}'::jsonb,
  dados         jsonb not null default '{}'::jsonb,
  recebido_em   timestamptz not null default now(),
  processado_em timestamptz
);
create index if not exists evento_inbox_tipo_idx on public.evento_inbox (tipo, recebido_em);

comment on table public.evento_inbox is
  'Caixa de entrada da malha de eventos (kit promo-tarefas). So service_role grava, via public.eventos_receber. O efeito por tipo (espelho de colaborador) acontece na mesma chamada.';

-- Espelho de colaborador: upsert por id do DP. Tolerante de proposito: a tabela
-- `external_collaborators` nasce na migration do canal (20261214120000_external_send_message),
-- que pode entrar antes ou depois desta. Sem a tabela a funcao nao faz nada e a caixa continua
-- sendo gravada; quando a tabela existir, o mesmo evento ja registrado pode ser reaplicado
-- pelo replay, sem perda.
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

  -- Regra do dono do dado: sem telefone o destinatario e pulado, nunca inferido do e-mail.
  -- 10/11 digitos (DDD + numero) recebem o DDI 55; fora de 12..15 fica nulo.
  v_fone := nullif(regexp_replace(coalesce(p_phone_e164, ''), '[^0-9]', '', 'g'), '');
  if v_fone is not null and length(v_fone) in (10, 11) then
    v_fone := '55' || v_fone;
  end if;
  if v_fone is not null and v_fone !~ '^[0-9]{12,15}$' then
    v_fone := null;
  end if;

  -- E-mail ja usado por OUTRO colaborador (a tabela tem unique em lower(email)): mantem o
  -- e-mail que ja estava naquela linha em vez de quebrar o lote inteiro do evento.
  begin
    insert into public.external_collaborators as c
      (dp_colaborador_id, email, full_name, phone_e164, active, source, synced_at, updated_at)
    values
      (btrim(p_dp_colaborador_id), lower(btrim(p_email)), p_full_name, v_fone, coalesce(p_active, true),
       'departamento_pessoal', now(), now())
    on conflict (dp_colaborador_id) do update set
      email      = coalesce(excluded.email, c.email),
      full_name  = coalesce(excluded.full_name, c.full_name),
      -- telefone nunca e apagado por evento que veio sem ele (o recorte publico do DP
      -- nao leva telefone; o numero, quando existir, foi cadastrado por outra via)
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
revoke all on function public.external_sync_colaborador(text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.external_sync_colaborador(text, text, text, text, boolean) to service_role;

-- Receber (edge `eventos-inbox`, depois de conferir a assinatura HMAC):
-- true = evento novo, false = repetido. O efeito roda so quando o evento e novo.
create or replace function public.eventos_receber(
  p_evento_id uuid,
  p_tipo text,
  p_origem text,
  p_ocorrido_em timestamptz,
  p_ids jsonb,
  p_dados jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo boolean;
begin
  insert into public.evento_inbox (evento_id, tipo, origem, ocorrido_em, ids, dados)
  values (p_evento_id, p_tipo, p_origem, p_ocorrido_em,
          coalesce(p_ids, '{}'::jsonb), coalesce(p_dados, '{}'::jsonb))
  on conflict (evento_id) do nothing;
  v_novo := found;

  if v_novo and p_tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado') then
    begin
      perform public.external_sync_colaborador(
        coalesce(p_ids ->> 'dp_colaborador_id', p_dados ->> 'colaborador_id'),
        p_dados ->> 'email_corporativo',
        coalesce(p_dados ->> 'nome_social', p_dados ->> 'nome'),
        coalesce(p_dados ->> 'telefone', p_dados ->> 'phone', p_dados ->> 'whatsapp'),
        p_tipo <> 'colaborador.desligado'
      );
    exception when others then
      -- A caixa e a fonte da verdade: falha de efeito nao pode fazer o emissor reenviar
      -- para sempre. O replay reaplica a partir de `evento_inbox`.
      raise warning 'eventos_receber: efeito de % falhou para %: %', p_tipo, p_evento_id, sqlerrm;
    end;
  end if;

  if v_novo then
    update public.evento_inbox set processado_em = now() where evento_id = p_evento_id;
  end if;

  return v_novo;
end;
$$;
revoke all on function public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb) to service_role;

-- Replay: reaplica o efeito dos eventos ja gravados (usado quando a tabela espelho nasce
-- depois, ou quando um efeito falhou). Nao republica nada, so age sobre a caixa.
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
    select evento_id, tipo, ids, dados
      from public.evento_inbox
     where tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado')
     order by recebido_em desc
     limit greatest(1, least(coalesce(p_limite, 500), 5000))
  loop
    perform public.external_sync_colaborador(
      coalesce(r.ids ->> 'dp_colaborador_id', r.dados ->> 'colaborador_id'),
      r.dados ->> 'email_corporativo',
      coalesce(r.dados ->> 'nome_social', r.dados ->> 'nome'),
      coalesce(r.dados ->> 'telefone', r.dados ->> 'phone', r.dados ->> 'whatsapp'),
      r.tipo <> 'colaborador.desligado'
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.eventos_reaplicar_colaboradores(int) from public, anon, authenticated;
grant execute on function public.eventos_reaplicar_colaboradores(int) to service_role;

-- So service_role (edges). O app nao le nem escreve a caixa: sem policy para anon e
-- authenticated, RLS nega por padrao; service_role ignora RLS.
alter table public.evento_inbox enable row level security;
revoke all on public.evento_inbox from anon, authenticated;
grant all on public.evento_inbox to service_role;