-- 20261221120000_INTEG_pedido_formalizado_atribui_conversao_talkx
-- Substituto do Bitrix24 no Talk X: negocio ganho vira conversao, receita e ROI.
--
-- O QUE MORRE COM O BITRIX: a X039 lia os negocios GANHOS no Bitrix
-- (`pull_won_deals` -> `contact_purchases`) e a X041 atribuia a venda ja registrada a
-- ultimo toque. Nem `contact_purchases` nem a leitura do Bitrix existem mais, e
-- `sales_deals` (o "negocio" do Zapp) esta VAZIA em producao (0 linhas em 05/12/2026)
-- porque nada grava `status = 'won'`.
--
-- DE ONDE VEM A VENDA AGORA: regra do dono (14/12/2026, K7/DD-20) — venda fechada e
-- SEMPRE por e-mail; quem formaliza e o Champions, dono do pedido. O ecossistema ja
-- publica isso no barramento do kit `promo-tarefas`: `pedido.formalizado@1`
-- (dono Promo_Champions_V2.1; ids `champions_pedido_id`, `singu_empresa_id`,
-- `singu_contato_id`; dados `numero`, `formalizado_em`, `meio`, `valor_total`).
--
-- Este migration liga o evento ao Talk X do Zapp, como ja se faz com
-- `colaborador.*` (20261219160300): gatilho `after insert` em `evento_inbox` -> o
-- efeito mora no BANCO, entao vale para a edge do kit, para replay e para SQL manual.
--
-- A ATRIBUICAO usa a regra do X041 ja entregue e testada, sem copia: o efeito grava a
-- venda em `talkx_conversions` (source 'deal', external_ref 'pedido:<id do pedido>')
-- ligada ao ULTIMO envio ao mesmo contato dentro de `attribution_window_days`;
-- `talkx_attribute_purchases` (X041) encontra essa linha pelo `conv:<id>` e NAO duplica.
-- `talkx_campaign_revenue` segue somando, entao receita e ROI por campanha passam a
-- mostrar venda real sem nenhuma mudanca na UI.
--
-- IDEMPOTENCIA: `talkx_conversions_dedupe_key` (campaign_id, source, external_ref) —
-- reentrega do mesmo pedido (a PK de `evento_inbox` ja trava o evento) ou replay do
-- efeito nao geram segunda conversao.
--
-- SEM RUIDO NA RECEITA: sem contato identificado, sem envio na janela, sem valor
-- positivo ou valor acima de `conversion_max_value`, a conversao NAO e inventada (mesma
-- escolha do X041: `rejected` em vez de receita falsa). O evento fica na caixa e o
-- motivo fica registrado em `talkx_compra_evento` — nao ha silencio.
--
-- NAO TOCA: `evento_inbox` (kit), `evento_inbox_colaborador` (outro efeito), a edge
-- `eventos-inbox` (copia verbatim do kit) e `20261219195000` (PR #4184 aberta).
--
-- rollback:
--   drop trigger if exists evento_inbox_pedido_formalizado on public.evento_inbox;
--   drop function if exists public.evento_inbox_efeito_pedido_formalizado();
--   drop function if exists public.eventos_aplicar_efeito_pedido_formalizado(text, jsonb, jsonb);
--   drop function if exists public.talkx_registrar_venda_pedido(text, text, timestamptz, numeric, text, jsonb);
--   drop table if exists public.talkx_compra_evento;
--   drop function if exists public.talkx_contato_do_singu(text, text);

-- -----------------------------------------------------------------------------
-- 1. Trilha do efeito: cada pedido formalizado que o Zapp decide, com o desfecho.
--    Sem isto, "nao entrou receita" nao teria explicacao.
-- -----------------------------------------------------------------------------
create table if not exists public.talkx_compra_evento (
  champions_pedido_id text primary key,
  singu_contato_id    text,
  singu_empresa_id    text,
  zapp_contact_id     uuid references public.contacts(id) on delete set null,
  recipient_id        uuid references public.talkx_recipients(id) on delete set null,
  campaign_id         uuid references public.talkx_campaigns(id) on delete set null,
  valor               numeric(12,2),
  formalizado_em      timestamptz,
  status              text not null
    check (status in ('atribuida','sem_contato','sem_valor','acima_do_teto','sem_envio_na_janela','duplicada','falhou')),
  motivo              text,
  conversion_id       uuid,
  evento_id           uuid,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now()
);

comment on table public.talkx_compra_evento is
  'X039/X041: trilha do efeito pedido.formalizado no Talk X. Uma linha por pedido do Champions, com o desfecho da atribuicao (atribuida, sem_contato, sem_valor, acima_do_teto, sem_envio_na_janela, duplicada, falhou) e a conversao gravada em talkx_conversions.';

create index if not exists talkx_compra_evento_status_idx
  on public.talkx_compra_evento (status, criado_em desc);
create index if not exists talkx_compra_evento_contato_idx
  on public.talkx_compra_evento (zapp_contact_id);

alter table public.talkx_compra_evento enable row level security;
revoke all on public.talkx_compra_evento from public, anon, authenticated;
grant select on public.talkx_compra_evento to service_role;
grant insert, update on public.talkx_compra_evento to service_role;

-- -----------------------------------------------------------------------------
-- 2. Quem e o contato no Zapp a partir do cadastro do Singu.
--    Ordem: vinculo explicito pelo contato (o mesmo usado pelo crm-integration) e,
--    sem ele, vinculo pela empresa — o pedido e da empresa e o cadastro do Singu
--    ainda nao carrega o contato do pedido (TAREFA E102/E103 do mural: o Gifts manda
--    so `singu_empresa_id`; por isso a empresa e o fallback obrigatorio).
--    Empresa com mais de um contato ligado no Zapp e ambiguidade -> nao atribui
--    (a regra do dono ja manda ambiguo ir para fila, nunca chutar).
-- -----------------------------------------------------------------------------
create or replace function public.talkx_contato_do_singu(
  p_singu_contato_id text,
  p_singu_empresa_id text
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with por_contato as (
    select l.zapp_contact_id
      from public.crm_contact_links l
     where nullif(btrim(coalesce(p_singu_contato_id, '')), '') is not null
       and l.external_contact_id = btrim(p_singu_contato_id)
     order by l.verified_at desc nulls last, l.linked_at desc
     limit 1
  ),
  por_empresa as (
    select (array_agg(distinct l.zapp_contact_id))[1] as zapp_contact_id
      from public.crm_contact_links l
     where nullif(btrim(coalesce(p_singu_empresa_id, '')), '') is not null
       and l.external_company_id = btrim(p_singu_empresa_id)
    having count(distinct l.zapp_contact_id) = 1
  )
  select coalesce((select zapp_contact_id from por_contato),
                  (select zapp_contact_id from por_empresa));
$$;

comment on function public.talkx_contato_do_singu(text, text) is
  'Resolve o contato do Zapp a partir dos ids do Singu (crm_contact_links): vinculo do contato primeiro; sem ele, vinculo unico da empresa. Empresa com varios contatos = ambiguo = NULL.';

revoke all on function public.talkx_contato_do_singu(text, text) from public, anon, authenticated;
grant execute on function public.talkx_contato_do_singu(text, text) to service_role;

-- -----------------------------------------------------------------------------
-- 3. Uma venda formalizada -> conversao 'deal' no ultimo toque dentro da janela.
-- -----------------------------------------------------------------------------
create or replace function public.talkx_registrar_venda_pedido(
  p_pedido_id     text,
  p_contato_singu text,
  p_empresa_singu text,
  p_ocorrido_em   timestamptz,
  p_valor         numeric,
  p_fonte         text,
  p_dados         jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pedido     text := nullif(btrim(coalesce(p_pedido_id, '')), '');
  v_ocorrido   timestamptz := coalesce(p_ocorrido_em, now());
  v_dados      jsonb := coalesce(p_dados, '{}'::jsonb);
  v_window     integer;
  v_teto       numeric;
  v_valor      numeric;
  v_contato    uuid;
  v_envio_id   uuid;   -- record do SELECT INTO e nulo sem linha; o id (NOT NULL) diz se achou
  v_envio_camp uuid;
  v_resultado  jsonb;
  v_status     text;
  v_motivo     text;
  v_conv_id    uuid;
begin
  if v_pedido is null then
    return jsonb_build_object('status', 'sem_pedido');
  end if;

  v_window := coalesce(
    (select nullif(value #>> '{}', '')::integer
       from public.talkx_settings where key = 'attribution_window_days'), 30);
  if v_window < 0 then
    v_window := 30;
  end if;
  v_teto := coalesce(
    (select (value #>> '{}')::numeric
       from public.talkx_settings where key = 'conversion_max_value'), 100000);

  v_valor := round(coalesce(p_valor, 0)::numeric, 2);
  v_contato := public.talkx_contato_do_singu(p_contato_singu, p_empresa_singu);

  if v_contato is null then
    v_status := 'sem_contato';
    v_motivo := 'pedido sem vinculo com contato do Zapp (crm_contact_links)';
  elsif v_valor <= 0 then
    v_status := 'sem_valor';
    v_motivo := 'pedido sem valor_total; receita nao e inventada';
  elsif v_valor > v_teto then
    v_status := 'acima_do_teto';
    v_motivo := 'valor_total acima de conversion_max_value (' || v_teto || ')';
  else
    -- Ultimo toque: envio mais recente ao MESMO contato, antes da formalizacao e dentro
    -- da janela (mesma regra do X041/`talkx_attribute_purchases`).
    select r.id, r.campaign_id
      into v_envio_id, v_envio_camp
      from public.talkx_recipients r
     where r.contact_id = v_contato
       and r.sent_at is not null
       and r.sent_at <= v_ocorrido
       and r.sent_at >= v_ocorrido - make_interval(days => v_window)
     order by r.sent_at desc, r.id
     limit 1;

    if v_envio_id is null then
      v_status := 'sem_envio_na_janela';
      v_motivo := 'nenhum envio do Talk X ao contato nos ' || v_window || ' dias antes da formalizacao';
    else
      begin
        v_resultado := public.record_talkx_conversion(
          v_envio_camp,
          'pedido:' || v_pedido,
          v_valor,
          'deal',
          'BRL',
          null,
          v_envio_id,
          v_ocorrido,
          jsonb_build_object(
            'fonte',           nullif(btrim(coalesce(p_fonte, '')), ''),
            'pedido_id',       v_pedido,
            'numero',          v_dados ->> 'numero',
            'meio',            v_dados ->> 'meio',
            'singu_contato_id', nullif(btrim(coalesce(p_contato_singu, '')), ''),
            'singu_empresa_id', nullif(btrim(coalesce(p_empresa_singu, '')), ''),
            'zapp_contact_id', v_contato,
            'recipient_id',    v_envio_id,
            'window_days',     v_window,
            'model',           'last_touch'
          )
        );
      exception
        when invalid_parameter_value or check_violation then
          -- record_talkx_conversion usa 22023 para valor negativo/futuro/fora do teto.
          -- Uma venda recusada nao pode derrubar o efeito nem a caixa do kit.
          v_status := 'falhou';
          v_motivo := 'recusado por record_talkx_conversion: ' || sqlerrm;
          v_resultado := null;
      end;

      if v_resultado is not null then
        if v_resultado ->> 'status' = 'recorded' then
          v_status := 'atribuida';
        else
          v_status := 'duplicada';
          v_motivo := 'conversao ja registrada para este pedido';
        end if;
        v_conv_id := nullif(v_resultado ->> 'id', '')::uuid;
      end if;
    end if;
  end if;

  insert into public.talkx_compra_evento as e
    (champions_pedido_id, singu_contato_id, singu_empresa_id, zapp_contact_id,
     recipient_id, campaign_id, valor, formalizado_em, status, motivo,
     conversion_id, evento_id, atualizado_em)
  values
    (v_pedido, nullif(btrim(coalesce(p_contato_singu, '')), ''),
     nullif(btrim(coalesce(p_empresa_singu, '')), ''), v_contato,
     v_envio_id, v_envio_camp, nullif(v_valor, 0), v_ocorrido, v_status, v_motivo,
     v_conv_id, nullif(v_dados ->> 'evento_id', '')::uuid, now())
  on conflict (champions_pedido_id) do update set
    singu_contato_id = coalesce(excluded.singu_contato_id, e.singu_contato_id),
    singu_empresa_id = coalesce(excluded.singu_empresa_id, e.singu_empresa_id),
    zapp_contact_id  = coalesce(excluded.zapp_contact_id, e.zapp_contact_id),
    recipient_id     = coalesce(excluded.recipient_id, e.recipient_id),
    campaign_id      = coalesce(excluded.campaign_id, e.campaign_id),
    valor            = coalesce(excluded.valor, e.valor),
    formalizado_em   = coalesce(excluded.formalizado_em, e.formalizado_em),
    -- 'duplicada'/'falhou' de uma reentrega nao apaga o desfecho bom ja registrado
    status           = case when excluded.status in ('atribuida', 'duplicada')
                            then excluded.status else e.status end,
    motivo           = case when excluded.status in ('atribuida', 'duplicada')
                            then excluded.motivo else e.motivo end,
    conversion_id    = coalesce(excluded.conversion_id, e.conversion_id),
    evento_id        = coalesce(excluded.evento_id, e.evento_id),
    atualizado_em    = now();

  return jsonb_build_object('status', v_status, 'pedido', v_pedido,
                            'conversion_id', v_conv_id, 'motivo', v_motivo);
end;
$$;

comment on function public.talkx_registrar_venda_pedido(text, text, text, timestamptz, numeric, text, jsonb) is
  'X039/X041 sem Bitrix: pedido formalizado no Champions vira conversao de origem deal atribuida ao ultimo envio do Talk X dentro da janela; o desfecho fica em talkx_compra_evento.';

revoke all on function public.talkx_registrar_venda_pedido(text, text, text, timestamptz, numeric, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.talkx_registrar_venda_pedido(text, text, text, timestamptz, numeric, text, jsonb)
  to service_role;

-- -----------------------------------------------------------------------------
-- 4. Traduz o envelope do kit (`pedido.formalizado`) e chama a regra.
-- -----------------------------------------------------------------------------
create or replace function public.eventos_aplicar_efeito_pedido_formalizado(
  p_tipo   text,
  p_ids    jsonb,
  p_dados  jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids   jsonb := coalesce(p_ids, '{}'::jsonb);
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_pedido text;
  v_valor numeric;
begin
  if p_tipo <> 'pedido.formalizado' then
    return;
  end if;
  v_pedido := nullif(btrim(coalesce(v_ids ->> 'champions_pedido_id', v_dados ->> 'pedido_id', '')), '');
  if v_pedido is null then
    return;  -- sem id do pedido nao ha chave de idempotencia: a caixa fica, o efeito nao age
  end if;
  -- valor_total e numero no contrato; aceitar texto numerico evita perder venda por
  -- produtor que serializa decimal como string.
  begin
    v_valor := nullif(btrim(coalesce(v_dados ->> 'valor_total', v_dados ->> 'valor', '')), '')::numeric;
  exception when others then
    v_valor := null;
  end;
  perform public.talkx_registrar_venda_pedido(
    v_pedido,
    v_ids ->> 'singu_contato_id',
    v_ids ->> 'singu_empresa_id',
    case
      when nullif(btrim(coalesce(v_dados ->> 'formalizado_em', '')), '') is null then null
      else (v_dados ->> 'formalizado_em')::timestamptz
    end,
    v_valor,
    'champions',
    jsonb_build_object(
      'evento_id', v_dados ->> 'evento_id',
      'numero',    v_dados ->> 'numero',
      'meio',      v_dados ->> 'meio'
    )
  );
end;
$$;

comment on function public.eventos_aplicar_efeito_pedido_formalizado(text, jsonb, jsonb) is
  'Efeito do Zapp no evento pedido.formalizado (kit promo-tarefas): traduz ids/dados e registra a venda no Talk X. Outros tipos nao tem efeito aqui.';

revoke all on function public.eventos_aplicar_efeito_pedido_formalizado(text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.eventos_aplicar_efeito_pedido_formalizado(text, jsonb, jsonb)
  to service_role;

-- -----------------------------------------------------------------------------
-- 5. Gatilho na caixa: vale para a edge do kit, para replay e para SQL manual.
-- -----------------------------------------------------------------------------
create or replace function public.evento_inbox_efeito_pedido_formalizado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo <> 'pedido.formalizado' then
    return new;
  end if;
  begin
    perform public.eventos_aplicar_efeito_pedido_formalizado(
      new.tipo,
      new.ids || jsonb_build_object('champions_pedido_id',
        coalesce(new.ids ->> 'champions_pedido_id', new.dados ->> 'champions_pedido_id')),
      new.dados || jsonb_build_object('evento_id', new.evento_id::text)
    );
  exception when others then
    -- A caixa e a fonte da verdade: falha de efeito vira aviso e o evento pode ser
    -- reaplicado por `eventos_reaplicar_pedidos`.
    raise warning 'evento_inbox_efeito_pedido_formalizado: % falhou para %: %',
      new.tipo, new.evento_id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.evento_inbox_efeito_pedido_formalizado() from public, anon, authenticated;
grant execute on function public.evento_inbox_efeito_pedido_formalizado() to service_role;

drop trigger if exists evento_inbox_pedido_formalizado on public.evento_inbox;
create trigger evento_inbox_pedido_formalizado
  after insert on public.evento_inbox
  for each row execute function public.evento_inbox_efeito_pedido_formalizado();

comment on trigger evento_inbox_pedido_formalizado on public.evento_inbox is
  'Substituto do Bitrix no Talk X (X039/X041): pedido formalizado no Champions entra como conversao de origem deal atribuida ao ultimo envio dentro da janela.';

-- Replay manual dos pedidos ja gravados na caixa (quando o vinculo com o Singu existia
-- depois do evento, ou quando o efeito estava desligado).
create or replace function public.eventos_reaplicar_pedidos(p_limite integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_evento  record;
  v_total   integer := 0;
  v_falhas  integer := 0;
begin
  if p_limite is null or p_limite <= 0 then
    raise exception 'talkx_replay_limite_invalido' using errcode = '22023';
  end if;
  for v_evento in
    select e.evento_id, e.tipo, e.ids, e.dados
      from public.evento_inbox e
     where e.tipo = 'pedido.formalizado'
       and e.processado_em is null
     order by e.recebido_em
     limit p_limite
  loop
    begin
      perform public.eventos_aplicar_efeito_pedido_formalizado(
        v_evento.tipo,
        v_evento.ids || jsonb_build_object('champions_pedido_id',
          coalesce(v_evento.ids ->> 'champions_pedido_id', v_evento.dados ->> 'champions_pedido_id')),
        v_evento.dados || jsonb_build_object('evento_id', v_evento.evento_id::text)
      );
      update public.evento_inbox set processado_em = now() where evento_id = v_evento.evento_id;
      v_total := v_total + 1;
    exception when others then
      v_falhas := v_falhas + 1;
      raise warning 'eventos_reaplicar_pedidos: % falhou: %', v_evento.evento_id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('reaplicados', v_total, 'falhas', v_falhas);
end;
$$;

comment on function public.eventos_reaplicar_pedidos(integer) is
  'Replay manual do efeito pedido.formalizado para eventos gravados na caixa e ainda sem processado_em. Seguro: a conversao e idempotente por (campanha, deal, pedido).';

revoke all on function public.eventos_reaplicar_pedidos(integer) from public, anon, authenticated;
grant execute on function public.eventos_reaplicar_pedidos(integer) to service_role;
