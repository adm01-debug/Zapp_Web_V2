-- =============================================================================
-- Zapp_Web_V2 -- destinos e funcao de publicacao de `cliente.respondeu` / `cliente.sinalizou_fechamento` no
-- barramento de eventos (kit promo-tarefas), como dono desses dois tipos.
--
-- Por que existe: o registro central (`contratos/registro.json` do promo-tarefas)
-- declara o Zapp como DONO de `cliente.respondeu` (destinos Champions e Gifts) e
-- `cliente.sinalizou_fechamento` (destino Champions), com chave de negocio
-- `resposta:{zapp_mensagem_id}` / `sinal:{zapp_mensagem_id}`. Ate aqui o Zapp nao
-- tinha nenhuma peca do kit (medido na main em 19/12/2026: nenhuma tabela
-- evento_*, nenhuma funcao eventos_*) e esses dois eventos nunca saiam.
--
-- Nada aqui le, escreve ou altera tabela existente do Zapp: so cria gatilho em
-- tabela ja existente (`messages`) e a funcao que publica.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Destinos que o Zapp assina hoje. O SEGREDO nunca fica no banco: so o NOME da
--    variavel de ambiente da edge que guarda a chave daquele destino. A url fica
--    nula ate o deploy do receptor (o despachante pula destino sem url); o nome
--    do destino ja entra agora para `eventos_publicar` nao recusar por
--    `sem_destino` (a publicacao falhada ficaria perdida na fila de falhas).
-- -----------------------------------------------------------------------------
-- url era NOT NULL no modelo; o destino sem url (aguardando deploy do receptor)
-- nao pode ser entregue, e e o despachante que garante isso. O check de formato
-- continua valendo para url preenchida.
alter table public.evento_destinos alter column url drop not null;

insert into public.evento_destinos (nome, url, tipos, segredo_env, nome_chave)
values
  ('champions', null, array['cliente.respondeu', 'cliente.sinalizou_fechamento'],
   'PROMO_EVENTOS_CHAMPIONS', 'ativa'),
  ('gifts', null, array['cliente.respondeu'],
   'PROMO_EVENTOS_GIFTS', 'ativa')
on conflict (nome) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Gatilho na mensagem de ENTRADA do contato. A tabela `messages` guarda o que
--    o evolution-webhook grava: `sender = 'contact'` e a mensagem que veio do
--    cliente, `external_id` e o id do WhatsApp (`key.id` da Evolution).
--    `resposta:{external_id}` na chave de negocio garante que reenvio do webhook
--    (mesma mensagem, mesmo external_id) nao publica duas vezes: a chave unica
--    da outbox recusa o segundo.
--
--    Conteudo da mensagem NAO vai no evento: quem consome busca na origem. O que
--    vai e o fato (qual mensagem, qual contato, que canal).
-- -----------------------------------------------------------------------------


-- NOTA (rebase na main de 15/12): `cliente.respondeu` ja tem fonte no Zapp pelo
-- `trg_cliente_respondeu_outbox` (`20261219130000_cliente_respondeu_outbox_v1.sql`),
-- que enfileira em `cliente_respondeu_outbox` para a edge `cliente-respondeu-despachar`.
-- Manter um segundo gatilho na MESMA mensagem faria o Champions e o Gifts receberem
-- o evento duas vezes. A funcao abaixo ficou no banco so para nao quebrar a
-- rollback/auditoria deste arquivo; NENHUM gatilho a chama.
-- Rollback completo: drop function if exists public.zapp_publicar_cliente_respondeu();

create or replace function public.zapp_publicar_cliente_respondeu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contato  text;
  v_telefone text;
  v_tipo     text := 'cliente.respondeu';
begin
  -- Sem external_id nao ha chave de negocio: nao publica (e nao inventa uma).
  if new.external_id is null or btrim(new.external_id) = '' then
    return new;
  end if;

  select c.name, c.phone into v_contato, v_telefone
    from public.contacts c
   where c.id = new.contact_id;

  perform public.eventos_publicar(
    v_tipo,
    'zapp',
    jsonb_build_object(
      'zapp_mensagem_id', new.external_id,
      'zapp_message_id',  new.id,
      'contato_id',       new.contact_id,
      'contato_nome',     v_contato,
      'contato_telefone', v_telefone,
      'canal',            'whatsapp',
      'tipo_mensagem',    new.message_type,
      'recebida_em',      new.created_at
    ),
    jsonb_build_object('zapp_mensagem_id', new.external_id),
    'resposta:' || new.external_id,
    1
  );
  return new;
exception
  -- Falha ao publicar NUNCA derruba a gravacao da mensagem: o webhook e a unica
  -- porta de entrada do WhatsApp e perder a mensagem e pior que perder o evento.
  when others then
    raise warning 'zapp_publicar_cliente_respondeu: %', sqlerrm;
    return new;
end;
$$;

comment on function public.zapp_publicar_cliente_respondeu() is
  'Publica cliente.respondeu no barramento (kit promo-tarefas) para cada mensagem de entrada com external_id.';
-- -----------------------------------------------------------------------------
-- 3. Gatilho auxiliar: `cliente.sinalizou_fechamento` continua sem fonte no Zapp.
--    Quem sinaliza fechamento hoje e o `clientes.sinalizou_fechamento` do CRM
--    (coluna de contato), nao uma mensagem. Ate essa coluna existir e o gatilho
--    ser escrito, o tipo fica registrado no destino `champions` acima (destino
--    existe, fonte nao): evento nao sai e `eventos_publicar` nao precisa ser
--    chamado. Registrado como pendencias em docs/integracoes/barramento-eventos.md.
-- -----------------------------------------------------------------------------

-- -----------------------------------------------------------------------------
-- 4. RLS: as tabelas do kit chegam sem policy (o kit as cria so nos arquivos
--    dele); `scripts/rls-audit.mjs` deste repo reprova tabela de `public` sem
--    nenhuma policy. service_role ja ignora RLS; anon/authenticated seguem sem
--    linha nenhuma. E o mesmo acrescimo que o Estoki fez na adocao dele.
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'outbox', 'outbox_entregas', 'evento_inbox',
    'evento_destinos', 'evento_publicacao_falha'
  ] loop
    if exists (select 1 from pg_tables where schemaname = 'public' and tablename = t) then
      execute format('drop policy if exists %I on public.%I', t || '_service_role', t);
      execute format('create policy %I on public.%I for all to service_role using (true) with check (true)',
                     t || '_service_role', t);
    end if;
  end loop;
end
$$;