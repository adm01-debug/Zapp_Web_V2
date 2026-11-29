Task t_598cbd7d: feat(db): ingest_inbound_message reabre conversa resolvida ou arquivada quando o contato escreve (SL-079)
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_598cbd7d
  max-retries: 2 (default)
  created:   2026-10-11 10:54 by claude
  started:   2026-10-11 11:49
  children:  t_a4e3109e

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workersql`.
Origem: pedido do Joaquim em 11/10/2026 (decisões: Arquivar passa a gravar o estado arquivada em ordem segura, e contadores dos chips pelo mesmo critério da lista) (plano: docs/plans/PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que existe e reaproveite. Se já estiver feito, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Sem migration, sem Edge Function, sem dependência nova. Fique estritamente nos arquivos listados no cartão.

REGRAS DE BANCO: migration ADITIVA em supabase/migrations/ (timestamp posterior ao último), com bloco `-- Rollback:` no topo. Funções: CREATE OR REPLACE sem perder REVOKE/GRANT existentes e com SET search_path onde a função for SECURITY DEFINER. Nenhum dado pessoal (telefone, texto de mensagem) em log ou auditoria. Siga o fluxo de banco do repositório (docs/hermes/FLUXO-HERMES.md, hermes-db-migrar no banco LOCAL com o papel real, db:guard, ledger de migrations). Produção NUNCA: a migration só entra no repositório; quem aplica é o Joaquim na promoção. Teste de permissão/comportamento obrigatório (vermelho antes, verde depois).

PROBLEMA
ADR-005 §3 manda que mensagem inbound de contato reabra a conversa (resolved|archived -> open), mas o corpo vigente de public.ingest_inbound_message (migration 20260905070000, sem edição posterior) não toca contacts.conversation_status. Prova já feita no cartão SL-079 (t_c72856ba, bloqueado esperando decisão do Joaquim; branch v2/sl-079-2610082045bb3a com teste vermelho->verde que pode ser trazido por git cherry-pick): em resolved e em archived a mensagem entra mas o status continua fechado. Decisão do Joaquim (11/10/2026): a migration PODE ser entregue no repositório; produção só na promoção dele. Em produção a flag inbox.status-fsm está ligada. Este cartão destrava o cartão E2 (Arquivar passa a gravar 'archived'): sem a reabertura, cliente que responder numa conversa arquivada ficaria sem aparecer na fila.

O QUE FAZER
1. Confirme no código atual que a lacuna existe (git grep conversation_status nas migrations de ingest_inbound_message). Se já estiver resolvida, escreva a prova em .tmp/relato.md e feche sem commit de código.
2. Crie migration nova com CREATE OR REPLACE de public.ingest_inbound_message: corpo vigente (20260905070000) preservado integralmente + ao final, quando a mensagem inbound do contato foi inserida (não em duplicata/idempotência) e a flag feature_flags 'inbox.status-fsm' estiver enabled, se contacts.conversation_status for 'resolved' ou 'archived', faça UPDATE para 'open' e conversation_status_changed_at = now(). Respeite o gatilho FSM enforce_conversation_status_transition (resolved|archived -> open é permitido; confirme lendo a função no banco local). Não mexa em assigned_to: a conversa reaberta volta para o mesmo responsável.
3. Preserve exatamente REVOKE de PUBLIC/anon/authenticated e GRANT só a service_role; mantenha a assinatura e o retorno (outcome) da função; bloco `-- Rollback:` no topo restaurando o corpo anterior.
4. Prove no banco LOCAL do cartão com o papel real service_role (hermes-db-migrar): resolved + inbound -> open; archived + inbound -> open; open + inbound -> continua open sem alterar changed_at; flag desligada -> status não muda; mensagem duplicada (mesmo external_id) -> não reabre de novo. Deixe isso como teste/script no padrão do repositório (veja como outros cartões de banco guardam a prova, ex.: supabase/tests ou scripts/db-audit).
5. Registre no relato os caminhos de entrada inbound (webhook do WhatsApp e shared/evolution-webhook-messages.ts) para confirmar que todos passam por esta RPC.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<timestamp>_ingest_inbound_message_reabre_conversa.sql (novo)
- arquivo(s) de teste/prova de banco no padrão do repositório (novos)

CRITÉRIO DE PRONTO
1. Mensagem inbound reabre resolved e archived para open com a flag ligada; nada muda com a flag desligada.
2. Prova local com service_role e teste versionado; grants preservados.
3. zapp-verify . --rapido verde.


Events (28):
  [2026-10-11 11:53] [run 10279] heartbeat
  [2026-10-11 11:54] [run 10279] heartbeat
  [2026-10-11 11:55] [run 10279] heartbeat
  [2026-10-11 11:56] [run 10279] heartbeat
  [2026-10-11 11:58] [run 10279] heartbeat
  [2026-10-11 11:59] [run 10279] heartbeat
  [2026-10-11 12:00] [run 10279] heartbeat
  [2026-10-11 12:01] [run 10279] heartbeat
  [2026-10-11 12:02] [run 10279] heartbeat
  [2026-10-11 12:03] [run 10279] heartbeat {'note': 'banco local subindo (zapp-db-local up via hermes-db-migrar); migration escrita'}
  [2026-10-11 12:03] [run 10279] heartbeat
  [2026-10-11 12:04] [run 10279] heartbeat
  [2026-10-11 12:05] [run 10279] heartbeat
  [2026-10-11 12:06] [run 10279] heartbeat
  [2026-10-11 12:07] [run 10279] heartbeat
  [2026-10-11 12:08] [run 10279] heartbeat
  [2026-10-11 12:09] [run 10279] heartbeat
  [2026-10-11 12:10] [run 10279] heartbeat
  [2026-10-11 12:11] [run 10279] heartbeat
  [2026-10-11 12:12] [run 10279] heartbeat

Runs (1):
  #10279 running      @workersql  active  2026-10-11 11:49
