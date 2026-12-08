-- =============================================================================================
-- LGPD-1 (continuacao) — o gatilho de conteudo das mensagens recusava o proprio expurgo
-- versao 20261204200000
--
-- Classe: CORRETIVA, nao destrutiva. CREATE OR REPLACE de uma funcao de gatilho.
-- Nao cria, altera nem remove tabela, coluna, policy, gatilho, indice, job ou grant.
-- O gatilho `trg_guard_message_immutable_columns` (20261011151650) continua o mesmo objeto,
-- com o mesmo evento (BEFORE UPDATE OF content, sender, created_at, external_id, contact_id,
-- agent_id, is_deleted) — so o corpo da funcao que ele executa muda.
-- Rollback: reaplicar o bloco CREATE OR REPLACE FUNCTION public.guard_message_immutable_columns
-- da 20261011151650_edit_message_rpc.sql (a unica diferenca e a excecao acrescentada aqui).
--
-- DEFEITO MEDIDO (banco oficial tnnnlkbymytvtqngbbqh, 06/12/2026 ~17:45 UTC)
--   Com a 20261204160000 ja aplicada (a guarda de `public.lgpd_purge_por_prazo` passou a
--   aceitar o pg_cron), o expurgo AINDA nao roda: a etapa 1 da funcao, que esvazia o texto da
--   mensagem vencida, e recusada pelo gatilho de conteudo. Ensaio em producao com rollback
--   forcado, chamando a funcao como chamador privilegiado:
--
--     etapa 1 — esvaziar mensagem vencida ....... RECUSADO: 42501 message_content_edit_requires_rpc
--     etapa 3 — anonimizar contato vencido ...... PASSOU (1 linha)
--     etapa 4 — apagar nota de contato anonimo .. PASSOU (0 linhas, nao ha nenhuma)
--
--   Como a etapa 1 estoura, a funcao inteira aborta e NENHUMA etapa persiste. Os tres jobs
--   (lgpd-purge-mensagens 04:17, lgpd-anonimiza-contatos 04:27, lgpd-purge-logs-90d 04:37)
--   trocariam `service_role_required` por `message_content_edit_requires_rpc` e seguiriam com
--   zero sucesso. Ha 1 mensagem vencida hoje (criada em 27/08/2024) que dispara isso.
--
-- CAUSA RAIZ
--   `public.lgpd_purge_por_prazo` e SECURITY DEFINER com dono `postgres`, entao dentro dela
--   `current_user` = 'postgres'. O bloco de conteudo do gatilho so libera:
--     1. o tombstone do soft delete  (`is_deleted` false -> true com '[Mensagem apagada]'), ou
--     2. `current_user = 'postgres'` COM `app.edit_message_rpc = 'on'` (a marca que a RPC
--        `public.edit_message` liga na sessao).
--   O expurgo nao e nenhum dos dois: escreve outro texto e nao liga aquela marca. O comentario
--   da 20261011151650 e explicito em que o conteudo "tem guarda propria que vale para o dono
--   tambem" — ou seja, o bloqueio e por desenho; o que faltava era prever o expurgo por prazo.
--   Os outros dois gatilhos de UPDATE da tabela (guard_message_delivery_internal_fields e
--   guard_message_provenance_fields) nao barram: ambos tem `IF current_user IN ('postgres',
--   'service_role') THEN RETURN NEW` na primeira linha.
--
-- CORRECAO
--   Uma excecao a mais no mesmo bloco, no formato que o gatilho ja usa para o tombstone do
--   soft delete, e tao estreita quanto possivel — as quatro condicoes valem JUNTAS:
--     a) `current_user = 'postgres'`                     -> so o dono da funcao SECURITY DEFINER;
--                                                           `authenticated` e `anon` nao entram.
--     b) `OLD.anonymized_at IS NULL`                     -> so a PRIMEIRA anonimizacao; reescrever
--                                                           mensagem ja expurgada continua proibido.
--     c) `NEW.anonymized_at IS NOT NULL`                 -> o carimbo de expurgo tem de ser gravado
--                                                           na mesma linha; nao serve para "editar".
--     d) texto exatamente '[mensagem expurgada por prazo de retencao]'
--                                                        -> o literal que a 20261128190000 escreve;
--                                                           qualquer outro texto segue recusado.
--   Nada mais muda: service_role continua saindo na primeira linha, a guarda de colunas
--   imutaveis, a de undelete e a exigencia da RPC `edit_message` para edicao de verdade
--   continuam identicas. Nenhum grant e tocado.
--
-- EFEITO NO NEGOCIO
--   A retencao por prazo (LGPD) passa a conseguir esvaziar o texto das mensagens vencidas, que
--   e a obrigacao legal que esses tres jobs existem para cumprir. Sem isso o expurgo roda em
--   erro todos os dias e nenhum dado vencido sai da base.
-- =============================================================================================

CREATE OR REPLACE FUNCTION public.guard_message_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  -- Edges (service_role) continuam atualizando status, external_id e midia.
  IF current_user = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Identidade da mensagem: nunca muda pelo cliente autenticado. O dono da RPC
  -- (postgres) nao e barrado aqui porque complete_outbound_message troca
  -- external_id/status; o conteudo tem guarda propria abaixo, que vale para ele
  -- tambem.
  IF current_user <> 'postgres' THEN
    IF NEW.sender IS DISTINCT FROM OLD.sender
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.external_id IS DISTINCT FROM OLD.external_id
       OR NEW.contact_id IS DISTINCT FROM OLD.contact_id
       OR NEW.agent_id IS DISTINCT FROM OLD.agent_id THEN
      RAISE EXCEPTION 'message_immutable_columns_forbidden'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Conteudo: so pela RPC edit_message (dono + marca de sessao) ou no soft
  -- delete inicial com o tombstone padrao. Um UPDATE direto de content por
  -- authenticated cai aqui, mesmo dentro da janela de edicao; ligar is_deleted=true
  -- com outro texto, reescrever uma mensagem ja apagada ou desfazer is_deleted
  -- nao vira atalho.
  IF OLD.is_deleted IS TRUE
     AND NEW.is_deleted IS NOT TRUE
     AND current_user NOT IN ('postgres', 'service_role') THEN
    RAISE EXCEPTION 'message_undelete_forbidden'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content
     AND NOT (OLD.is_deleted IS NOT TRUE
              AND NEW.is_deleted IS TRUE
              AND NEW.content = '[Mensagem apagada]')
     AND NOT (current_user = 'postgres'
              AND coalesce(current_setting('app.edit_message_rpc', true), 'off') = 'on')
     -- Expurgo por prazo (LGPD, 20261128190000 + 20261204160000): o dono da funcao
     -- SECURITY DEFINER grava o tombstone de retencao na primeira anonimizacao da linha.
     AND NOT (current_user = 'postgres'
              AND OLD.anonymized_at IS NULL
              AND NEW.anonymized_at IS NOT NULL
              AND NEW.content = '[mensagem expurgada por prazo de retencao]') THEN
    RAISE EXCEPTION 'message_content_edit_requires_rpc'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- O comentario da 20261011151650 nao mencionava o expurgo por prazo.
COMMENT ON FUNCTION public.guard_message_immutable_columns() IS
  'Gatilho de trg_guard_message_immutable_columns: protege identidade e texto da mensagem. service_role passa; o dono (postgres) edita texto so pela RPC edit_message (marca app.edit_message_rpc) ou gravando o tombstone do expurgo por prazo da LGPD na primeira anonimizacao da linha; authenticated nao reescreve texto, nao desfaz is_deleted e nao muda colunas de identidade.';
