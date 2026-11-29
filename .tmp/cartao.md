Task t_069395b8: feat(db): registro de chamadas à Evolution e de eventos do webhook (sem conteúdo), com retenção
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_069395b8
  max-retries: 2 (default)
  created:   2026-10-11 14:41 by claude
  started:   2026-10-11 15:41

Body:
ESPECIALISTA DA ÁREA: workersql (banco de dados, migrations e RLS). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workersql`.
Origem: auditoria de paridade V3 -> V2 do documento docs/estado/01-frontend.md da V3 (relatório em docs/audits/AUDITORIA_PARIDADE_V3_FRONTEND_PARTE6_2026-10-11.md) e pedido do Joaquim em 11/10/2026 ("crie todos os cartões já"). Antes de mexer, confira no código ATUAL (branch dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se a lacuna já estiver resolvida, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Regras do dono que valem aqui: nenhuma informação sai do sistema (sem exportar, baixar, copiar payload ou imprimir); toda tela nova só para os papéis indicados (NavigationService/ProtectedRoute) e com RLS no banco.

REGRAS DE BANCO: migration ADITIVA em supabase/migrations/ (timestamp posterior ao último). RLS ligada em toda tabela nova, com política explícita (nada de USING (true)). Funções SECURITY DEFINER com SET search_path = pg_catalog, public e checagem de auth.uid(); GRANT só ao papel necessário (REVOKE do público). Papéis: usar is_admin(), is_admin_or_supervisor() ou has_role(). Nenhum dado pessoal (telefone, texto de mensagem) em log ou auditoria. Siga o fluxo de banco do repositório (docs/hermes/FLUXO-HERMES.md, scripts/db-audit, db:guard, ledger de migrations) e atualize os tipos gerados no mesmo cartão. Teste de permissão obrigatório: quem pode, quem não pode e anônimo.

PROBLEMA
FATOS: a V2 não registra as chamadas à Evolution (sucesso/falha, latência, tentativas) nem os eventos recebidos pelo webhook de forma consultável; a V3 tinha AdminEvolutionApiLogsPage, AdminWebhookEventsPage e AdminWebhookOverviewPage. Suporte não consegue investigar por que algo não saiu ou não chegou.

O QUE FAZER
1. Tabela evolution_api_calls: id, created_at, instance, endpoint (só o caminho, sem query), method, status_code, ok, latency_ms, attempt, retry_reason, error_code. Tabela webhook_events_log: id, received_at, instance, event_type, message_type, processing_status ('ok'|'ignored'|'error'), error_code, latency_ms. NENHUM telefone, texto, mídia ou token.
2. RLS: só admin lê; escrita só service_role. Índices por tempo e instância. Retenção de 30 dias por job agendado (pg_cron já usado na V2).
3. Funções de agregação para a tela: totais, taxa de erro, latência média/p90 por instância e por hora.
4. Testes de contrato.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<timestamp>_evolution_observability.sql
- supabase/tests/ ou tests/contracts/
- src/integrations/supabase/types.ts (gerado)

CRITÉRIO DE PRONTO
1. Tabelas sem PII, com RLS, retenção e testes.
2. zapp-verify . --rapido verde.


Events (26):
  [2026-10-11 15:44] [run 10426] heartbeat
  [2026-10-11 15:45] [run 10426] heartbeat
  [2026-10-11 15:46] [run 10426] heartbeat
  [2026-10-11 15:48] [run 10426] heartbeat
  [2026-10-11 15:49] [run 10426] heartbeat
  [2026-10-11 15:50] [run 10426] heartbeat
  [2026-10-11 15:51] [run 10426] heartbeat
  [2026-10-11 15:52] [run 10426] heartbeat
  [2026-10-11 15:53] [run 10426] heartbeat
  [2026-10-11 15:54] [run 10426] heartbeat
  [2026-10-11 15:55] [run 10426] heartbeat
  [2026-10-11 15:56] [run 10426] heartbeat
  [2026-10-11 15:57] [run 10426] heartbeat
  [2026-10-11 15:58] [run 10426] heartbeat
  [2026-10-11 15:59] [run 10426] heartbeat
  [2026-10-11 16:00] [run 10426] heartbeat
  [2026-10-11 16:01] [run 10426] heartbeat
  [2026-10-11 16:02] [run 10426] heartbeat
  [2026-10-11 16:03] [run 10426] heartbeat
  [2026-10-11 16:04] [run 10426] heartbeat

Runs (1):
  #10426 running      @workersql  active  2026-10-11 15:41
