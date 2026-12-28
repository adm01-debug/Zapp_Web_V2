-- Tirar o NOT VALID de 11 constraints CHECK que ja nao tem nada a validar.
--
-- CAUSA
-- Uma constraint criada com NOT VALID passa a valer para toda linha nova, mas o
-- Postgres nunca verifica as que ja estavam la: a constraint fica marcada
-- `convalidated = false` ate alguem rodar VALIDATE CONSTRAINT. Enquanto isso:
--
--   1. o planner nao pode usar a expressao para simplificar predicado nem para
--      excluir relacao, porque nao ha garantia de que ela vale para a tabela
--      inteira (`pg_constraint.convalidated` e' exatamente esse selo);
--   2. o catalogo semantico do projeto continua sinalizando passivo onde nao ha,
--      o que custa tempo de diagnostico a cada varredura.
--
-- MEDIDO EM PRODUCAO (`tnnnlkbymytvtqngbbqh`, so leitura, 21/12/2026)
-- As 11 constraints abaixo foram conferidas uma a uma, contando as linhas que
-- violariam cada expressao:
--
--   constraint                                     violacoes   linhas na tabela
--   ---------------------------------------------  ---------   ----------------
--   department_audit_logs_action_check                      0                  0
--   department_invitations_status_check                     0                  0
--   department_invitations_use_count_within_max             0                  0
--   regras_tarefa_condicao_valida                           0                  0
--   regras_tarefa_responsavel_valido                        0                  0
--   scheduled_messages_message_type_valid_check             0                  0
--   scheduled_messages_status_valid_check                   0                  0
--   tarefa_anexos_arquivo_check                             0                  0
--   tarefas_prazo_finito                                    0                  0
--   voice_command_logs_response_length_check                0                  0
--   voice_command_logs_transcript_length_check              0                  0
--
-- As sete tabelas estao VAZIAS hoje, entao nao ha correcao de dado nenhuma aqui:
-- o ganho e' de catalogo e de planner, e o VALIDATE e' instantaneo.
--
-- SEGURANCA DO LOCK
-- VALIDATE CONSTRAINT toma SHARE UPDATE EXCLUSIVE, que nao bloqueia SELECT,
-- INSERT, UPDATE nem DELETE, e nao reescreve a tabela. Com zero linhas, a
-- varredura de validacao termina sem ler bloco nenhum.
--
-- IDEMPOTENTE
-- Validar uma constraint ja validada e' no-op no Postgres (nao levanta erro), e
-- o guard `IF EXISTS` no catalogo evita falhar caso alguma seja renomeada ou
-- removida por outra migration antes desta rodar.
--
-- ROLLBACK
-- Nao ha: uma vez validada, a constraint so volta a NOT VALID se for derrubada e
-- recriada com NOT VALID. Como nenhuma linha viola e as tabelas estao vazias,
-- reverter nao tem efeito pratico. Se mesmo assim for preciso, para cada par
-- (tabela, constraint) da lista:
--   ALTER TABLE public.<tabela> DROP CONSTRAINT <constraint>;
--   ALTER TABLE public.<tabela> ADD CONSTRAINT <constraint> CHECK (<expr>) NOT VALID;
-- com <expr> lido de `pg_get_constraintdef` antes do DROP.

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
$$;
