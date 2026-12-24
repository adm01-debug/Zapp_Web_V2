-- trg_sla_desfecho_resolucao: na reabertura, liberar so o ciclo mais recente.
--
-- CAUSA
-- O gatilho e' assimetrico. Ao RESOLVER, chama
-- `record_sla_resolution_outcome`, que por desenho fecha apenas o ciclo mais
-- recente do contato (`ORDER BY created_at DESC, id DESC LIMIT 1`). Ao REABRIR,
-- faz:
--
--   UPDATE public.conversation_sla
--      SET resolved_at = NULL, resolution_breached = NULL
--    WHERE contact_id = NEW.id
--      AND resolved_at IS NOT NULL;
--
-- Sem LIMIT e sem ordem: libera TODOS os ciclos ja fechados do contato. Fecha
-- um, reabre N. Cada ciclo que algum dia foi fechado volta a contar como aberto
-- a cada reabertura, e `check_sla_violations` volta a percorre-lo.
--
-- ESTADO EM PRODUCAO (`tnnnlkbymytvtqngbbqh`, so leitura, 21/12/2026)
-- A assimetria ainda nao e' a origem do passivo de 3.393 ciclos abertos
-- excedentes: 533 dos 542 contatos com mais de um ciclo aberto nunca tiveram
-- ciclo nenhum fechado, logo nunca passaram por reabertura. O passivo vem de
-- `register_first_response_internal`, cujo `ON CONFLICT (contact_id) WHERE
-- first_response_at IS NULL` nunca casa (a linha inserida ja traz
-- `first_response_at`), somado ao fato de so 30 linhas terem sido fechadas em
-- toda a historia. Esta migration fecha a porta antes que o passivo cresca por
-- esse lado tambem: hoje ha 197 contatos resolvidos e 30 ciclos fechados, e
-- basta um deles com varios ciclos ser reaberto para o problema se multiplicar.
--
-- A CORRECAO
-- Liberar so o ciclo mais recente entre os fechados, com exatamente o mesmo
-- criterio de desempate de `record_sla_resolution_outcome`
-- (`ORDER BY created_at DESC, id DESC`), para que resolver e reabrir sejam
-- operacoes simetricas: o que o fechamento fechou e' o que a reabertura libera.
--
-- O QUE ESTA MIGRATION NAO FAZ
-- Nao mexe no ciclo de primeira resposta (o comentario original ja dizia que o
-- historico do que ja aconteceu fica), nao fecha ciclo nenhum, nao apaga linha
-- nenhuma e nao altera `register_first_response_internal`. O passivo de 3.393
-- ciclos abertos continua la: zera-lo e' mudanca de dado, do dono.
--
-- PERDA DE DADO QUE ISSO TAMBEM FECHA
-- O UPDATE sem LIMIT zera `resolution_breached` junto com `resolved_at`. Entao
-- cada reabertura apaga, dos ciclos historicos, o registro de que o SLA FOI
-- FURADO naquele ciclo -- informacao que nenhuma outra coluna guarda.
--
-- VERIFICADO em Postgres 16.15 descartavel, com a versao de producao preservada
-- lado a lado como `trg_sla_desfecho_resolucao_orig`, o mesmo gatilho
-- (AFTER UPDATE OF conversation_status ON contacts FOR EACH ROW) e o mesmo
-- `record_sla_resolution_outcome`, cada cenario numa transacao com ROLLBACK:
--
--   C1  contato com 5 ciclos, 3 fechados e 2 abertos
--       resolver  -> as duas: 4 fechados, 1 aberto
--       reabrir   -> producao: 5 ABERTOS, 0 fechados (perde os 3 historicos)
--                    esta:     3 fechados, 2 abertos (volta ao estado de antes)
--
--   C2  contato com 1 ciclo fechado (resolution_breached = true) e 1 aberto
--       inicial              21/11:fechado/true  11/12:aberto
--       producao, resolver+reabrir  21/11:ABERTO/null  11/12:aberto
--       esta, resolver+reabrir      21/11:fechado/true 11/12:aberto
--       esta, segunda rodada        21/11:fechado/true 11/12:aberto  (idempotente)
--       ou seja: resolver e reabrir voltou a ser identidade, e a marca de SLA
--       furado do ciclo historico deixou de ser apagada.
--
--   C3  reabrir sem nenhum ciclo fechado, contato sem ciclo nenhum, e uma
--       mudanca de status que nao e' resolver nem reabrir
--       as duas versoes: nenhuma mexe em nada -- identicas.
--
-- ROLLBACK
-- Reaplicar o corpo anterior com CREATE OR REPLACE: a diferenca esta so no
-- UPDATE do ramo de reabertura.

CREATE OR REPLACE FUNCTION public.trg_sla_desfecho_resolucao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF NEW.conversation_status = 'resolved'
     AND OLD.conversation_status IS DISTINCT FROM 'resolved' THEN
    PERFORM public.record_sla_resolution_outcome(
      NEW.id,
      coalesce(NEW.conversation_status_changed_at, now())
    );
  ELSIF OLD.conversation_status = 'resolved'
        AND NEW.conversation_status IS DISTINCT FROM 'resolved' THEN
    -- Reabertura: o desfecho anterior deixa de ser o resultado vigente. O ciclo
    -- de primeira resposta NAO e' reescrito (o historico do que ja aconteceu
    -- fica); apenas resolved_at/resolution_breached sao liberados.
    -- Um ciclo so, o mais recente entre os fechados, com o mesmo criterio de
    -- record_sla_resolution_outcome: fechar e reabrir tem de ser simetricos.
    -- Sem isso um contato com N ciclos ja fechados voltava com os N abertos.
    UPDATE public.conversation_sla cs
       SET resolved_at = NULL,
           resolution_breached = NULL
     WHERE cs.id = (
       SELECT c2.id
         FROM public.conversation_sla c2
        WHERE c2.contact_id = NEW.id
          AND c2.resolved_at IS NOT NULL
        ORDER BY c2.created_at DESC, c2.id DESC
        LIMIT 1
     );
  END IF;

  RETURN NULL;
END;
$function$;
