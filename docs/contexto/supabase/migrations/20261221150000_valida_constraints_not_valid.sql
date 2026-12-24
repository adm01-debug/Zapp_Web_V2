DO $$
DECLARE
  alvo record;
BEGIN
  FOR alvo IN
    SELECT c.conname, t.relname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND c.contype = 'c'
       AND NOT c.convalidated
       AND (t.relname, c.conname) IN (
             ('department_audit_logs', 'department_audit_logs_action_check'),
             ('department_invitations', 'department_invitations_status_check'),
             ('department_invitations', 'department_invitations_use_count_within_max'),
             ('regras_tarefa', 'regras_tarefa_condicao_valida'),
             ('regras_tarefa', 'regras_tarefa_responsavel_valido'),
             ('scheduled_messages', 'scheduled_messages_message_type_valid_check'),
             ('scheduled_messages', 'scheduled_messages_status_valid_check'),
             ('tarefa_anexos', 'tarefa_anexos_arquivo_check'),
             ('tarefas', 'tarefas_prazo_finito'),
             ('voice_command_logs', 'voice_command_logs_response_length_check'),
             ('voice_command_logs', 'voice_command_logs_transcript_length_check')
           )
     ORDER BY t.relname, c.conname
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I VALIDATE CONSTRAINT %I',
      alvo.relname, alvo.conname
    );
    RAISE NOTICE 'validada: public.%.%', alvo.relname, alvo.conname;
  END LOOP;
END
$$
