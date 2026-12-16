-- 20261219195000_INTEG_zapp_publica_sinalizou_fechamento
-- Publica `cliente.sinalizou_fechamento` no barramento quando a conversa do contato
-- e encerrada. O schema, as RPCs e a fila vem do kit (20261215021000_promo_eventos);
-- esta migration so traz a FONTE do evento no Zapp.
--
-- Depende da malha de eventos do kit estar na main. Nao cria tipo, tabela nem RPC
-- de evento: usa `eventos_publicar` e `evento_destinos` de la.
--
-- FONTE: a propria RPC que encerra a conversa. `set_conversation_status` e o unico
-- caminho aceito para mudar `contacts.conversation_status`
-- (20261113171300_conversation_status_regras_e_so_por_rpc.sql: guard
-- `conversation_status_requires_rpc` recusa UPDATE direto de authenticated/anon).
-- Entao encerramento = p_next = 'resolved' ali. O gatilho abaixo observa a coluna,
-- nao uma tela: qualquer caminho (RPC, set_conversations_status em lote,
-- close_conversation_atomic, reopen) passa por ele.
--
-- O QUE NAO MUDA: `set_conversation_status` nao e tocada; o gatilho e BEFORE UPDATE,
-- so devolve NEW ja marcado (nao faz UPDATE separado), e captura qualquer falha
-- (`when others then raise warning`) ? encerrar a conversa nunca falha por causa
-- do barramento. `zapp_ultimo_sinal_em` fica NULO de proposito: so o gatilho
-- escreve nele, e e o que permite encerrar -> reabrir -> encerrar sem repetir
-- evento para o MESMO contato (a chave unica da outbox e por mensagem; aqui nao
-- ha mensagem).
--
-- Conteudo da conversa NAO vai no evento: so o fato (qual contato, qual gatilho,
-- quando) e os identificadores que o CRM ja usa.
--
-- rollback:
--   drop trigger if exists trg_zapp_publica_sinalizou_fechamento on public.contacts;
--   drop function if exists public.zapp_publicar_sinalizou_fechamento();
--   alter table public.contacts drop column if exists zapp_ultimo_sinal_em;

-- -----------------------------------------------------------------------------
-- 1. Marca no contato para nao repetir o sinal (nao mexe em coluna existente).
-- -----------------------------------------------------------------------------
alter table public.contacts
  add column if not exists zapp_ultimo_sinal_em timestamptz;

comment on column public.contacts.zapp_ultimo_sinal_em is
  'Ultima vez que o Zapp publicou cliente.sinalizou_fechamento para este contato (evita repetir evento em encerramento repetido). Escrito so pelo gatilho do barramento.';

-- -----------------------------------------------------------------------------
-- 2. Publicacao.
-- -----------------------------------------------------------------------------
create or replace function public.zapp_publicar_sinalizou_fechamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo   text := 'cliente.sinalizou_fechamento';
  v_chave  text;
begin
  -- Encerramento repetido (ou reaberto sem novo encerramento) nao gera evento novo.
  if new.zapp_ultimo_sinal_em is not null then
    return new;
  end if;

  -- Identificadores do contrato v1: zapp_mensagem_id/zapp_conversa_id/
  -- zapp_conexao_id sao obrigatorios no schema do evento (v1.json). Neste sistema
  -- contato e conversa sao a mesma linha (`contacts`), e a mensagem que levou ao
  -- encerramento e a ultima da conversa. Sem nenhuma mensagem com external_id nao
  -- ha identificador de WhatsApp para citar: nao publica (e nao inventa).
  select m.external_id
    into v_chave
    from public.messages m
   where m.contact_id = new.id
     and m.external_id is not null
     and btrim(m.external_id) <> ''
   order by m.created_at desc
   limit 1;

  if v_chave is null then
    return new;
  end if;

  perform public.eventos_publicar(
    v_tipo,
    'zapp',
    jsonb_build_object(
      'gatilho',      'conversa_encerrada',
      'recebido_em',  now(),
      'canal',        'whatsapp'
    ),
    -- `singu_contato_id` NAO vai: `contacts` nao tem vinculo com o Singu (nenhuma
    -- coluna singu_* na tabela), entao preencher com new.id::text declarava o id do
    -- Zapp como id do Singu e o Champions casaria o contato errado. O campo e
    -- opcional no contrato: ausente = o consumidor casa pelo telefone da conversa.
    jsonb_build_object(
      'zapp_mensagem_id',  v_chave,
      'zapp_conversa_id',  new.id::text,
      'zapp_conexao_id',   'zapp'
    ),
    -- Chave por ENCERRAMENTO, nao por contato: encerrar ? reabrir ? encerrar de novo e
    -- um sinal novo. clock_timestamp() e o relogio da transacao em curso; agora
    -- (nao conversation_status_changed_at, que so a RPC atualiza e fica NULL em
    -- UPDATE direto de service_role). zapp_ultimo_sinal_em evita repetir dentro do
    -- MESMO encerramento.
    'sinal:' || new.id::text || ':' || clock_timestamp()::text,
    1
  );

  -- Marca gravada por OLD: o gatilho de publicacao e BEFORE UPDATE e devolve NEW
  -- ja marcado. Um UPDATE separado aqui colidiria com a linha que esta sendo
  -- atualizada ("tuple to be updated was already modified by an operation triggered
  -- by the current command").
  new.zapp_ultimo_sinal_em := now();
  return new;
exception
  when others then
    raise warning 'zapp_publicar_sinalizou_fechamento: %', sqlerrm;
    return new;
end;
$$;

comment on function public.zapp_publicar_sinalizou_fechamento() is
  'Publica cliente.sinalizou_fechamento no barramento (kit promo-tarefas) quando a conversa do contato e encerrada.';

drop trigger if exists trg_zapp_publica_sinalizou_fechamento on public.contacts;
create trigger trg_zapp_publica_sinalizou_fechamento
  before update on public.contacts
  for each row
  when (new.conversation_status = 'resolved' and old.conversation_status is distinct from 'resolved')
  execute function public.zapp_publicar_sinalizou_fechamento();

-- -----------------------------------------------------------------------------
-- 3. Reabrir a conversa limpa a marca: o proximo encerramento volta a sinalizar.
--    (Sem isto o contato ficaria mudo no barramento para sempre.)
-- -----------------------------------------------------------------------------
create or replace function public.zapp_limpar_sinal_ao_reabrir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- So o NEW: a marca e coluna desta mesma linha, entao basta reescreve-la na
  -- atualizacao que esta acontecendo. UPDATE em public.contacts aqui seria
  -- reentrante (o proprio gatilho dispara em toda atualizacao da tabela).
  new.zapp_ultimo_sinal_em := null;
  return new;
end;
$$;

drop trigger if exists trg_zapp_limpa_sinal_ao_reabrir on public.contacts;
create trigger trg_zapp_limpa_sinal_ao_reabrir
  before update on public.contacts
  for each row
  when (old.conversation_status = 'resolved' and new.conversation_status is distinct from 'resolved')
  execute function public.zapp_limpar_sinal_ao_reabrir();
