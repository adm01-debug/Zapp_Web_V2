Task t_4ba1e853: feat(edge): message-delivery registra cada tentativa em message_attempts
  status:    running
  assignee:  edgar
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_4ba1e853
  max-retries: 2 (default)
  created:   2026-10-11 09:22 by claude
  started:   2026-10-11 10:04
  parents:   t_3403a565

Body:
ESPECIALISTA DA ÁREA: edgar (Edge Functions e APIs). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: edgar`.
Origem: auditoria de paridade V3 -> V2 (docs/audits/AUDITORIA_PARIDADE_V3_CHAT_UI_PARTE1_2026-10-11.md) e decisão do Joaquim em 11/10/2026 (faixa C aprovada: tudo será implementado). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se o defeito/lacuna já estiver resolvido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

DEPENDÊNCIA: este cartão só começa depois dos cartões pai. Se ao abrir você não achar o que eles criam, o pai ainda não integrou: bloqueie dizendo qual.

PROBLEMA
A Edge supabase/functions/message-delivery/index.ts já faz claim, complete e fail da mensagem (fail_outbound_message na linha ~174, complete_outbound_message na ~327), mas não guarda o erro do provedor por tentativa.

O QUE FAZER
1. Depois de cada claim, complete e fail, chamar public.log_message_attempt (service client) com outcome claimed, sent, failed_retryable ou failed_final, attempt_no = delivery_attempt_count, duration_ms medido.
2. Mapear o erro do provedor para error_code estável: provider_http_<status>, timeout, invalid_number, rate_limited, connection_unavailable, unknown. error_message e provider_response SANITIZADOS: remover telefones, tokens, URLs assinadas e o texto da mensagem antes de gravar.
3. REGRA CRÍTICA (já comentada em index.ts:345): falha ao registrar a tentativa NUNCA pode transformar uma mensagem enviada em falha visível ao cliente. Capture o erro do log, registre só o código no log da função e siga.
4. Testes Deno: cada desfecho grava a linha certa; erro no log não muda o resultado do envio; sanitização remove telefone e token de exemplo.

ARQUIVOS QUE PODE TOCAR
- supabase/functions/message-delivery/index.ts
- supabase/functions/_shared/ (helper novo de log de tentativa e de sanitização)
- testes Deno da função

CRITÉRIO DE PRONTO
1. Cada tentativa gera ao menos uma linha em message_attempts com código e erro sanitizados.
2. Falha do registro não afeta o envio (teste).
3. Testes Deno verdes. zapp-verify . --rapido verde.


Events (24):
  [2026-10-11 10:04] [run 10122] claimed {'lock': 'Joaquim:15012', 'expires': 1791724773, 'run_id': 10122}
  [2026-10-11 10:04] [run 10122] spawned {'pid': 20160, 'started_at': '|179172387359'}
  [2026-10-11 10:04] [run 10122] heartbeat
  [2026-10-11 10:05] [run 10122] heartbeat
  [2026-10-11 10:06] [run 10122] heartbeat
  [2026-10-11 10:07] [run 10122] heartbeat
  [2026-10-11 10:08] [run 10122] heartbeat
  [2026-10-11 10:09] [run 10122] heartbeat
  [2026-10-11 10:10] [run 10122] heartbeat
  [2026-10-11 10:12] [run 10122] heartbeat
  [2026-10-11 10:13] [run 10122] heartbeat
  [2026-10-11 10:14] [run 10122] heartbeat
  [2026-10-11 10:15] [run 10122] heartbeat
  [2026-10-11 10:16] [run 10122] heartbeat
  [2026-10-11 10:17] [run 10122] heartbeat
  [2026-10-11 10:18] [run 10122] heartbeat
  [2026-10-11 10:19] [run 10122] heartbeat
  [2026-10-11 10:20] [run 10122] heartbeat
  [2026-10-11 10:21] [run 10122] heartbeat
  [2026-10-11 10:22] [run 10122] heartbeat

Runs (1):
  #10122 running      @edgar  active  2026-10-11 10:04
