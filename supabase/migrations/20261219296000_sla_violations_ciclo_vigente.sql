-- check_sla_violations: percorrer UM ciclo por contato (o vigente), nao todos os
-- ciclos abertos do mesmo contato.
--
-- CAUSA
-- `conversation_sla` guarda um registro por ciclo de primeira resposta:
-- `register_first_response_internal` insere uma linha nova a cada resposta, e o
-- `ON CONFLICT (contact_id) WHERE first_response_at IS NULL` dessa funcao nunca
-- casa, porque a linha inserida ja traz `first_response_at` preenchido. Fechar
-- um ciclo so acontece em `record_sla_resolution_outcome`, que por desenho fecha
-- apenas o ciclo MAIS RECENTE quando o contato e' marcado resolvido.
--
-- Resultado medido em producao (`tnnnlkbymytvtqngbbqh`, so leitura, 21/12/2026):
--
--   conversation_sla abertos ................. 4.405 linhas
--   contatos distintos por tras delas ..........  873
--   contatos com mais de um ciclo aberto .......  542
--   ciclos abertos excedentes ................. 3.393
--   pior caso, um unico contato ...............   173 ciclos abertos
--   linhas ja fechadas, em toda a historia .....    30
--
-- O laco de `check_sla_violations` filtra por `cs.resolved_at IS NULL` e por isso
-- percorre as 4.246 linhas que sobrevivem ao join com `contacts`, ou seja faz
-- 4,9x o trabalho necessario para 873 contatos.
--
-- Nada disso muda o resultado: `sla_violation_upsert` e' idempotente por
-- (contact_id, violation_type) gracas ao indice unico parcial
-- `sla_violations_ativos_uidx`, e `resolve_applicable_*_minutes` dependem apenas
-- do contact_id, logo todas as linhas de um mesmo contato chegam ao mesmo alvo.
-- As 3.373 iteracoes excedentes sao `SELECT ... FOR UPDATE` + `UPDATE` repetidos
-- na MESMA linha de `sla_violations`, dentro da mesma transacao.
--
-- O PRECO
--   pg_stat_statements: `check_sla_violations()` com 6.366 chamadas,
--   1.332,7 ms de media, 8.484 s acumulados.
--   pg_stat_user_tables: 23.220.016 UPDATEs em `sla_violations`, uma tabela de
--   1.301 linhas e 1.160 kB, contra 1.301 INSERTs.
--   pg_stat_user_indexes: 23.240.520 varreduras de `sla_violations_ativos_uidx`.
--
-- O ESTADO DE HOJE, por tick
--   4.243 das 4.246 linhas violam, TODAS na faixa de 300% (o teto):
--     ja tem violacao ativa na mesma faixa ... 4.243
--     subiram de faixa .......................     0
--     precisam de violacao nova ..............     0
--   nenhuma das 4.246 esta sem primeira resposta, logo o ramo (a) do laco
--   (first_response) nao roda, e `sla_rules` esta VAZIA, logo o alvo de
--   resolucao de todo contato e' o mesmo: o default de `sla_configurations`.
--
-- A CORRECAO
-- Por contato, o laco passa a ver no maximo DOIS ciclos, os unicos que podem
-- mudar o resultado:
--   (i)  o que ainda nao teve resposta -- so ele dispara o ramo (a), e o indice
--        unico parcial `ux_conversation_sla_open_per_contact` garante no maximo
--        um por contato;
--   (ii) entre os ja respondidos, o que espera ha mais tempo -- dele sai a maior
--        faixa do ramo (b), porque `sla_violation_upsert` so SOBE de faixa.
-- O ramo (b) roda uma vez por contato, na candidata que espera ha mais tempo
-- (a primeira do contato, pelo ORDER BY). O filtro `resolved_at IS NULL`
-- continua, de modo que nenhum contato que hoje entra no laco deixa de entrar.
--
-- POR QUE NAO BASTA PEGAR O CICLO MAIS RECENTE
-- A primeira versao desta migration usava `DISTINCT ON (contact_id)` ordenado
-- por `created_at DESC`, o "ciclo vigente" de `record_sla_resolution_outcome`.
-- O teste de equivalencia reprovou: um contato com ciclo SEM resposta antigo e
-- ciclo respondido novo perdia a violacao de primeira resposta (875 -> 874) e
-- tinha a faixa de resolucao rebaixada de 300 para 150, porque o ciclo mais
-- recente nao e' o mais critico. O criterio certo e' quem espera ha mais tempo,
-- nao quem chegou por ultimo.
--
-- SOBRE `elapsed_minutes` E O HISTORICO
-- Hoje, com N linhas do mesmo contato, vence a ultima que o laco processa, e a
-- ordem nao e' determinada: o plano e' um Hash Join sem `ORDER BY`, entao o
-- valor gravado e' arbitrario entre os N ciclos, e conforme a ordem sorteada a
-- funcao chega a abrir e fechar uma faixa intermediaria, gerando uma linha de
-- historico que em outra execucao nao apareceria. Depois desta migration o
-- `elapsed_minutes` e' sempre o do ciclo que espera ha mais tempo, e o historico
-- e' determinado.
--
-- O QUE ESTA MIGRATION NAO FAZ
-- Nao fecha ciclo nenhum e nao apaga linha nenhuma: os 3.393 ciclos abertos
-- excedentes continuam la, e qualquer contagem de "SLA aberto" por LINHA segue
-- inflada em ~5x. Fechar esse passivo e decidir se o ciclo anterior deve ser
-- marcado resolvido quando o cliente volta a perguntar e' mudanca de dado e de
-- regra de negocio -- do dono, nao desta migration. A assimetria de
-- `trg_sla_desfecho_resolucao` (fecha 1 ciclo ao resolver, mas reabre TODOS ao
-- reabrir) tambem fica, e vale corrigir em separado; ela nao e' a origem do
-- passivo (533 dos 542 contatos duplicados nunca tiveram ciclo fechado, logo
-- nunca passaram por reabertura).
--
-- VERIFICADO em Postgres 16.15 descartavel, com a versao de producao preservada
-- lado a lado como `check_sla_violations_orig`, sobre um cenario do tamanho do
-- real (873 contatos abertos, 3.909 linhas abertas em `conversation_sla`, pior
-- caso de 173 ciclos num unico contato, 197 contatos resolvidos, `sla_rules`
-- vazia e o default de 5/60 minutos em `sla_configurations`). Cada cenario rodou
-- duas vezes, uma por versao, cada uma na sua transacao com ROLLBACK,
-- comparando retorno, estado ativo (md5 de contato|tipo|faixa|alvo), contagem de
-- ativas, contagem de historico e a distribuicao por faixa:
--
--   C1  sla_violations vazia ............................. identico (873 novas)
--   C2  estado de producao, 873 ativas na faixa 300 ...... identico (0 novas)
--   C3  faixas 150/200/300 misturadas, com subida ........ identico (569 novas)
--   C4  ramo de primeira resposta, 100 sem resposta ...... identico (1.073 novas)
--   C5  resolvidos com violacao ativa (fechamento) ....... identico (873 novas)
--   C6  ciclo sem resposta antigo + respondido novo ...... identico (875 novas)
--
-- Tempo no mesmo descartavel, estado de producao, tres rodadas por versao:
--   `check_sla_violations_orig` .... 148,1 / 200,8 / 209,3 ms
--   esta versao .................... 44,5 / 47,5 / 39,7 ms
-- O laco cai de 3.909 para 873 iteracoes nesse cenario; em producao a reducao
-- medida e' de 4.246 para 873, isto e', 4,9x menos iteracoes.
--
-- ROLLBACK
-- Reaplicar o corpo anterior com CREATE OR REPLACE: a diferenca esta so na
-- consulta do laco e na guarda `v_contato_anterior` do ramo (b).

CREATE OR REPLACE FUNCTION public.check_sla_violations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_agora timestamptz := now();
  v_novas integer := 0;
  r record;
  v_target integer;
  v_inicio timestamptz;
  v_elapsed integer;
  v_pct integer;
  v_faixa integer;
  v_contato_anterior uuid := NULL;
BEGIN
  -- Só conversas ABERTAS contam como violação viva: quem já foi resolvido não
  -- gera mais escalonamento (o histórico de violação do passado fica na tabela).
  -- No máximo dois ciclos por contato, em vez de todos os abertos:
  -- conversation_sla acumula uma linha por ciclo de primeira resposta e quase
  -- nada é fechado, então sem isso o laço repete o mesmo contato até 173 vezes,
  -- chamando um upsert idempotente que reescreve a mesma linha de
  -- sla_violations. Os dois ciclos escolhidos são os únicos que podem mudar o
  -- resultado: o que ainda não teve resposta (ramo a) e, entre os respondidos,
  -- o que espera há mais tempo (maior faixa do ramo b).
  FOR r IN
    WITH abertos AS (
      SELECT cs.id, cs.contact_id, cs.first_message_at, cs.first_response_at,
             c.queue_id, c.assigned_to
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
      WHERE cs.resolved_at IS NULL
        AND c.conversation_status IS DISTINCT FROM 'resolved'
        AND cs.first_message_at IS NOT NULL
    ),
    candidatos AS (
      -- o ciclo que ainda não teve resposta: só ele dispara o ramo (a), e o
      -- índice único parcial ux_conversation_sla_open_per_contact garante no
      -- máximo um por contato.
      SELECT * FROM abertos WHERE first_response_at IS NULL
      UNION ALL
      -- entre os já respondidos, o que espera há mais tempo: é dele que sai a
      -- maior faixa do ramo (b), porque sla_violation_upsert só sobe de faixa.
      SELECT DISTINCT ON (contact_id) * FROM abertos WHERE first_response_at IS NOT NULL
      ORDER BY contact_id, first_response_at, id
    )
    SELECT contact_id, first_message_at, first_response_at, queue_id, assigned_to
    FROM candidatos
    -- o que espera há mais tempo primeiro: é a candidata do ramo (b)
    ORDER BY contact_id, coalesce(first_response_at, first_message_at), id
  LOOP
    -- (a) primeira resposta
    IF r.first_response_at IS NULL THEN
      v_target := public.resolve_applicable_first_response_minutes(r.contact_id);
      v_inicio := r.first_message_at;
      v_elapsed := GREATEST(0, floor(extract(epoch FROM (v_agora - v_inicio)) / 60)::integer);
      v_pct := CASE WHEN coalesce(v_target, 0) > 0
                    THEN floor(v_elapsed * 100.0 / v_target)::integer ELSE 0 END;
      v_faixa := CASE WHEN v_pct >= 300 THEN 300
                      WHEN v_pct >= 200 THEN 200
                      WHEN v_pct >= 150 THEN 150 ELSE NULL END;
      IF v_faixa IS NOT NULL THEN
        v_novas := v_novas + public.sla_violation_upsert(
          r.contact_id, r.queue_id, r.assigned_to, 'first_response', v_faixa, v_target, v_elapsed);
      END IF;
    END IF;

    -- (b) resolução: o prazo corre desde a primeira resposta (ou desde a
    -- primeira mensagem, se o atendente ainda não respondeu). Uma vez por
    -- contato, na candidata que espera há mais tempo -- a primeira do contato
    -- pelo ORDER BY acima. Rodar nas duas candidatas daria o mesmo estado ativo,
    -- mas pela ordem poderia abrir e fechar uma faixa intermediária de
    -- histórico, que é exatamente o que a versão sem ORDER BY fazia ou não
    -- conforme o plano escolhido.
    IF v_contato_anterior IS DISTINCT FROM r.contact_id THEN
      v_contato_anterior := r.contact_id;
      v_target := public.resolve_applicable_resolution_minutes(r.contact_id);
      v_inicio := coalesce(r.first_response_at, r.first_message_at);
      v_elapsed := GREATEST(0, floor(extract(epoch FROM (v_agora - v_inicio)) / 60)::integer);
      v_pct := CASE WHEN coalesce(v_target, 0) > 0
                    THEN floor(v_elapsed * 100.0 / v_target)::integer ELSE 0 END;
      v_faixa := CASE WHEN v_pct >= 300 THEN 300
                      WHEN v_pct >= 200 THEN 200
                      WHEN v_pct >= 150 THEN 150 ELSE NULL END;
      IF v_faixa IS NOT NULL THEN
        v_novas := v_novas + public.sla_violation_upsert(
          r.contact_id, r.queue_id, r.assigned_to, 'resolution', v_faixa, v_target, v_elapsed);
      END IF;
    END IF;
  END LOOP;

  -- Fecha a violação ativa de quem já foi resolvido, para não ficar presa como
  -- ativa para sempre (o que travaria a UI de War Room).
  UPDATE public.sla_violations v
  SET resolved_at = v_agora
  WHERE v.resolved_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.contacts c
      WHERE c.id = v.contact_id
        AND (c.conversation_status = 'resolved'
             OR NOT EXISTS (SELECT 1 FROM public.conversation_sla cs
                            WHERE cs.contact_id = v.contact_id AND cs.resolved_at IS NULL))
    );

  RETURN v_novas;
END;
$function$;
