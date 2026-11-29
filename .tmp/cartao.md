Task t_4e49a6dc: feat(db): RPCs assumir_conversa e devolver_conversa_fila
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_4e49a6dc
  max-retries: 2 (default)
  created:   2026-10-11 09:22 by claude
  started:   2026-10-11 09:36
  children:  t_a8569ebe

Body:
ESPECIALISTA DA ÁREA: workersql (banco de dados, migrations e RLS). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workersql`.
Origem: auditoria de paridade V3 -> V2 (docs/audits/AUDITORIA_PARIDADE_V3_CHAT_UI_PARTE1_2026-10-11.md) e decisão do Joaquim em 11/10/2026 (faixa C aprovada: tudo será implementado). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se o defeito/lacuna já estiver resolvido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

REGRAS DE BANCO: migration ADITIVA em supabase/migrations/ (timestamp posterior ao último). RLS ligada em toda tabela nova, com política explícita (nada de USING (true)). Funções SECURITY DEFINER com SET search_path = pg_catalog, public e checagem de auth.uid(); GRANT só ao papel necessário (REVOKE do público). Papéis: usar is_admin(), is_admin_or_supervisor() ou has_role(). Nenhum dado pessoal (telefone, texto de mensagem) em log ou auditoria. Siga o fluxo de banco do repositório (docs/hermes/FLUXO-HERMES.md, scripts/db-audit, db:guard, ledger de migrations) e atualize os tipos gerados no mesmo cartão. Teste de permissão obrigatório: quem pode, quem não pode e anônimo.

PROBLEMA
A conversa vive em contacts (assigned_to, queue_id, conversation_status). Há Transferir (TransferDialog) mas não existe 'Assumir' nem 'Devolver à fila' com checagem de permissão e auditoria (TicketActionsBar da V3). Decisão do Joaquim: criar assumir + devolver, SEM roteador sticky.

O QUE FAZER
1. Primeiro leia os valores reais de contacts.conversation_status e como a inbox e o SLA os usam; mantenha a semântica existente.
2. public.assume_conversation(p_contact_id uuid): exige auth.uid(); quem pode: membro da fila do contato (queue_members) ou is_admin_or_supervisor(). Se já houver outro responsável, só is_admin_or_supervisor() assume por cima. Define assigned_to=auth.uid(), atualiza conversation_status e conversation_status_changed_at para o estado 'em atendimento' existente, grava audit_logs. Concorrência segura (UPDATE condicionado ao responsável esperado; perdeu a corrida = erro claro).
3. public.return_conversation_to_queue(p_contact_id uuid, p_reason text default null): só o responsável atual ou is_admin_or_supervisor(). Zera assigned_to, mantém queue_id, devolve o status ao estado 'na fila' existente, grava audit_logs com o motivo (sem texto de mensagem). Idempotente.
4. Retornar jsonb com o novo estado (assigned_to, queue_id, conversation_status).
5. Testes: membro da fila assume; não membro não assume; assumir por cima só supervisor; devolver pelo responsável; devolver por outro agente (nega); corrida entre dois agentes (só um vence); anônimo nada.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<timestamp>_assume_return_conversation.sql
- testes de banco
- src/integrations/supabase/types.ts (gerado)

CRITÉRIO DE PRONTO
1. Duas RPCs criadas, restritas, auditadas e registradas no ledger.
2. Testes de permissão e de corrida verdes.
3. db:guard e zapp-verify . --rapido verde.


Events (19):
  [2026-10-11 09:22] created {'assignee': 'workersql', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 09:23] reprioritized {'priority': 9}
  [2026-10-11 09:36] [run 10103] claimed {'lock': 'Joaquim:15012', 'expires': 1791723066, 'run_id': 10103}
  [2026-10-11 09:36] [run 10103] spawned {'pid': 20916, 'started_at': '|179172216628'}
  [2026-10-11 09:36] [run 10103] heartbeat
  [2026-10-11 09:37] [run 10103] heartbeat
  [2026-10-11 09:38] [run 10103] heartbeat
  [2026-10-11 09:39] [run 10103] heartbeat
  [2026-10-11 09:40] [run 10103] heartbeat
  [2026-10-11 09:41] [run 10103] heartbeat
  [2026-10-11 09:42] [run 10103] heartbeat
  [2026-10-11 09:43] [run 10103] heartbeat
  [2026-10-11 09:44] [run 10103] heartbeat
  [2026-10-11 09:45] [run 10103] heartbeat
  [2026-10-11 09:46] [run 10103] heartbeat
  [2026-10-11 09:47] [run 10103] heartbeat
  [2026-10-11 09:48] [run 10103] heartbeat
  [2026-10-11 09:49] [run 10103] heartbeat
  [2026-10-11 09:50] [run 10103] heartbeat

Runs (1):
  #10103 running      @workersql  active  2026-10-11 09:36
