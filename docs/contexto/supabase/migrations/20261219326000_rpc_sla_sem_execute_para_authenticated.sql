REVOKE EXECUTE ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) FROM authenticated

REVOKE EXECUTE ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) FROM authenticated

COMMENT ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) IS
  'Abre ou sobe a faixa da violacao de SLA de um contato. SECURITY DEFINER, escreve em sla_violations ignorando RLS e nao checa o chamador: so o banco (check_sla_violations, pelos crons sla-escalation) e service_role podem executar. NAO conceder EXECUTE a authenticated -- o parametro p_assigned_to permitiria fabricar violacao contra outro agente.'

COMMENT ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) IS
  'Fecha o ciclo de SLA mais recente do contato e grava resolution_breached. SECURITY DEFINER, contorna a policy "Admins can update SLA" de conversation_sla: so o trigger trg_sla_desfecho_resolucao e service_role podem executar. NAO conceder EXECUTE a authenticated -- p_resolved_at e controlado pelo chamador e permitiria fechar ciclo retrodatado.'
