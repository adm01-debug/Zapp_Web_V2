COMMENT ON TABLE public.automation_executions IS
  'Trilha de execucao das automacoes: uma linha por disparo, com trigger_type, event_key, matched_keyword e o que foi planejado, aplicado e pulado (actions_planned/applied/skipped em jsonb) mais o erro, quando houve. Escrita por run_automations (SECURITY DEFINER); leitura so de admin ou supervisor, pela policy "Authenticated can view automation executions". [SEM TELA: intencional por ora] O historico tem leitor natural em src/components/automations/AutomationsManager.tsx, mas em 26/12/2026 public.automations tem 0 linhas — sem automacao cadastrada o painel abriria vazio. Rever quando a primeira automacao for cadastrada.'

COMMENT ON TABLE public.tarefa_times_dp IS
  'De-para OPCIONAL entre departamento do Departamento Pessoal e time do Tarefas (dp_departamento, time_id, atualizado_em). Lida por tarefas_aplicar_colaborador (SECURITY DEFINER, sem EXECUTE para authenticated: quem chama e o service_role do webhook do DP); sem a linha a funcao usa o departamento cru e devolve aviso departamento_sem_de_para, entao a ausencia de mapeamento nao quebra nada. [SEM TELA: intencional] Dois motivos, o segundo decisivo: a UI do Tarefas vive em src/vendor/promo-tarefas/, imutavel aqui pelo guard check-promo-tarefas.mjs; e, mesmo fora do vendor, a tela nao teria o que oferecer — time_id e texto livre sem FK e tarefa_quadros, a fonte dos times, tem 0 linhas em 26/12/2026. Primeiro cadastrar time, depois o de-para.'

DO $$
DECLARE
  alvo record;
BEGIN
  FOR alvo IN
    SELECT p.oid::regprocedure AS assinatura, p.proname
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('conversation_closure_day', 'register_conversation_ownership')
       AND obj_description(p.oid, 'pg_proc') IS NULL
  LOOP
    EXECUTE format(
      'COMMENT ON FUNCTION %s IS %L',
      alvo.assinatura,
      'ORFA em 2026-12-26: sem .rpc() no app, sem trigger, policy, cron, view ou CHECK'
      || ' constraint que a chame, e sem sucessora em uso (ao contrario de'
      || ' release_conversation -> release_conversation_ownership e de'
      || ' talkx_template_metrics -> talkx_template_stats). Mesmo padrao do achado A-06'
      || ' de docs/audits/AUDITORIA_MIGRACAO_DB_2026-08-27.md. [SEM TELA: e funcao'
      || ' auxiliar, nao funcionalidade] Nao remover sem aprovacao.'
    );
    RAISE NOTICE 'declarada orfa: public.%', alvo.proname;
  END LOOP;
END
$$

COMMENT ON VIEW public.pode_fechar_sinais_pendentes IS
  'Sinais de "pode fechar" ainda pendentes, derivados de pode_fechar_sinais. Recebeu security_invoker=on pela migration 20261221170000, entao a RLS de quem consulta continua valendo. [SEM TELA: sem consumidor em 2026-12-26] Nenhuma funcao, view, policy ou arquivo de src/ e supabase/functions/ a le; a tabela de origem pode_fechar_sinais e declarada [RLS-sem-policy: intencional] pela migration 20261221160000. Nao remover sem aprovacao.'
