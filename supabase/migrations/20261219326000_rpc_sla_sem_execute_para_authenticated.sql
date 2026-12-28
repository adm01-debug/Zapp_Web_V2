-- Duas RPCs de SLA estao chamaveis por qualquer atendente logado, sem checagem.
--
-- CAUSA
-- O Supabase tem `ALTER DEFAULT PRIVILEGES` concedendo EXECUTE em funcoes novas
-- do schema `public` a `authenticated` (pg_default_acl do dono `postgres` =
-- {postgres=X,anon=X,authenticated=X,service_role=X}). O padrao que as migrations
-- deste repositorio usam para fechar uma funcao e
--
--   REVOKE ALL ON FUNCTION ... FROM PUBLIC;
--   GRANT EXECUTE ON FUNCTION ... TO service_role;
--
-- e esse REVOKE **nao remove** o grant NOMINAL a `authenticated`: `PUBLIC` e um
-- pseudo-papel distinto. O autor fecha a funcao achando que fechou, o CI nao
-- reclama, e a funcao continua exposta como RPC pelo PostgREST.
--
-- O caso mais claro e `record_sla_resolution_outcome`: a propria migration que a
-- criou (20261209120000_dash021_desfecho_resolucao_sla.sql, linha 99) escreve
-- `REVOKE ALL ... FROM PUBLIC; GRANT EXECUTE ... TO service_role;` -- so
-- service_role -- e mesmo assim em producao o proacl e
-- {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}.
--
-- POR QUE A RLS NAO SALVA
-- As duas sao SECURITY DEFINER com dono `postgres`, e `pg_roles.rolbypassrls`
-- de postgres e true: a funcao escreve ignorando RLS. As policies das tabelas
-- alvo nao se aplicam a ela.
--
-- O QUE UM ATENDENTE CONSEGUE HOJE (medido em producao, 21/12/2026, so leitura)
--
-- 1. `sla_violation_upsert(contact_id, queue_id, assigned_to, tipo, faixa,
--    alvo, decorridos)` -- `sla_violations` tem RLS ligada e UMA unica policy,
--    de SELECT; policies de INSERT/UPDATE/DELETE = 0. Esta RPC e o unico
--    caminho de escrita na tabela, e esta aberta. O corpo nao tem nenhum guard
--    (`pg_get_functiondef` nao casa com auth.uid, require_contact_edit_permission,
--    is_admin_or_supervisor nem is_contact_visible_to_user): aceita o
--    `p_assigned_to` que o chamador mandar. Um agente pode FABRICAR violacao de
--    SLA contra um colega, passando um contato proprio e o perfil do colega.
--    Os CHECK da tabela limitam os valores (faixa em 150/200/300, tipo em
--    first_response/resolution), mas nao quem aparece como responsavel.
--    A tabela esta viva: 1.302 linhas, 874 abertas, ultima deteccao
--    2026-12-21 13:35:00, e o painel le dela
--    (src/components/sla/SLAEscalationPanel.tsx, src/hooks/sla/useSlaViolations.ts).
--
-- 2. `record_sla_resolution_outcome(p_contact_id, p_resolved_at)` -- grava
--    `resolved_at = coalesce(p_resolved_at, now())` no ciclo mais recente do
--    contato e calcula `resolution_breached` contra esse mesmo timestamp, que o
--    chamador controla. `conversation_sla` tem exatamente UMA policy de UPDATE,
--    `Admins can update SLA`, com `is_admin_or_supervisor((SELECT auth.uid()))`.
--    Via esta RPC um atendente contorna essa policy e fecha, como nao-estourado
--    ou retrodatado, qualquer um dos 4.432 ciclos abertos de hoje. Ela nao
--    desfaz estouro ja gravado (os 30 ciclos com `resolution_breached = true`
--    estao todos com `resolved_at` nao nulo, e a funcao so age em ciclo aberto).
--
-- POR QUE O REVOKE E SEGURO AQUI
-- Nenhuma das duas e chamada pelo front nem por edge: a busca em `src/`,
-- `supabase/functions/`, `api/` e `server/` so encontra a entrada de tipo em
-- `src/integrations/supabase/types.ts` (:18465 e :17828). Quem as chama e o
-- banco:
--   - `sla_violation_upsert` <- `check_sla_violations()` (SECURITY DEFINER,
--     dono postgres), disparada pelos crons `sla-escalation-5min` (jobid 42) e
--     `sla-escalation-notify` (jobid 66);
--   - `record_sla_resolution_outcome` <- o trigger `trg_sla_desfecho_resolucao`,
--     criado na linha 114 da propria migration que a definiu.
-- Uma funcao chamada de dentro de outra funcao, ou de um trigger, nao passa
-- pelo EXECUTE de `authenticated`: o cron roda como `postgres` e o trigger roda
-- no privilegio de quem disparou a instrucao, com a cadeia de SECURITY DEFINER
-- ja estabelecida. `service_role` mantem EXECUTE, que e o que as edges usam.
--
-- ESCOPO
-- Esta migration conserta SO estes dois casos. O padrao errado
-- (`REVOKE ... FROM PUBLIC` sem `REVOKE ... FROM authenticated`) aparece em 366
-- `REVOKE ALL ON FUNCTION` das migrations deste repositorio, 242 deles sem
-- `GRANT` a `authenticated`. Varrer os demais e decidir caso a caso qual delas
-- DEVE ficar aberta e trabalho proprio, em PR propria: revogar em massa sem ler
-- cada chamador quebraria o front.
--
-- ROLLBACK
--   GRANT EXECUTE ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) TO authenticated;
--   GRANT EXECUTE ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) FROM authenticated;

REVOKE EXECUTE ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) FROM authenticated;

COMMENT ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) IS
  'Abre ou sobe a faixa da violacao de SLA de um contato. SECURITY DEFINER, escreve em sla_violations ignorando RLS e nao checa o chamador: so o banco (check_sla_violations, pelos crons sla-escalation) e service_role podem executar. NAO conceder EXECUTE a authenticated -- o parametro p_assigned_to permitiria fabricar violacao contra outro agente.';

COMMENT ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) IS
  'Fecha o ciclo de SLA mais recente do contato e grava resolution_breached. SECURITY DEFINER, contorna a policy "Admins can update SLA" de conversation_sla: so o trigger trg_sla_desfecho_resolucao e service_role podem executar. NAO conceder EXECUTE a authenticated -- p_resolved_at e controlado pelo chamador e permitiria fechar ciclo retrodatado.';
