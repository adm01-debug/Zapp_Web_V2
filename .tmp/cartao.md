Task t_b7ea35bb: fix(db): conversa sem resposta passa a existir no SLA e o estouro é detectado no prazo
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_b7ea35bb
  max-retries: 2 (default)
  created:   2026-10-12 09:54 by claude
  started:   2026-10-12 23:01
  parents:   t_787e5033
  children:  t_ebc0c2e4

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs 02-features-batch1 e 03-features-batch2 (plano em `docs/plans/PLANO_PARIDADE_V3_BATCH1_BATCH2_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-b1b2/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

ATENÇÃO: SA1 (`record_sla_alert`, `sla_alert_events`) está done mas FORA do HEAD (branch `v2/sla-alert-events-and-preferences-*`). SR1/NB1 (SLA de Resolução) NÃO devem ser trazidos: decisão de 03/09 removeu esse conceito.

PROBLEMA (evidência conferida)
Banco real: `conversation_sla` tem 1.830 linhas, 0 sem resposta (`first_response_at` sempre preenchido) e 465 contatos distintos entre 3.108 ativos; 1.417 estouradas. O único escritor é `register_first_response_internal`, que só insere quando alguém responde. Resultado: dashboards, War Room, relatório e o realtime só enxergam estouro DEPOIS da resposta tardia; a taxa fica superestimada; não há alerta no prazo; nenhum job de SLA existe em `cron.job`. A V3 também não tinha esse cron (`auto-escalate-sla` arquivada), então é melhoria, mas é o furo mais importante do SLA.

O QUE FAZER
1. Crie um job `pg_cron` (1 min, nome `sla-first-response-sweep`): para cada contato cuja última mensagem de ENTRADA do cliente ainda não teve resposta humana, crie/atualize a linha ABERTA em `conversation_sla` com o prazo de `resolve_applicable_sla` (PB-39); ao passar o prazo marque `first_response_breached = true` (o UPDATE dispara o realtime que `useSLANotifications` já escuta) e chame `record_sla_alert` com `warning` (limiar) e `breached` (SA1, branch fora do HEAD: traga pela base do JSON da fila).
2. Defina o CICLO: cada nova mensagem do cliente depois de uma resposta abre novo ciclo (hoje o cliente que volta fica sem timer, `VirtualizedRealtimeList.tsx:372-377`); não crie linha duplicada por contato (use o índice/chave existente e `ON CONFLICT`).
3. Idempotente, com limite de lote, sem varrer 3.108 contatos a cada minuto (use índice sobre mensagens recentes). Sem backfill de histórico antigo.
4. Prova no banco local: cenário A (cliente escreve, ninguém responde → linha aberta → estoura no prazo → 1 alerta), B (resposta no prazo → fecha sem estouro), C (cliente volta → novo ciclo), D (job repetido não duplica). Liste no relato o efeito esperado nos percentuais dos painéis.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_sla_open_rows_sweep.sql (novo)
- supabase/tests/

CRITÉRIO DE PRONTO
1. Conversa sem resposta existe no SLA.
2. Estouro detectado no prazo e alerta uma vez.
3. Job idempotente e leve.
4. `zapp-verify . --rapido` verde.


Events (43):
  [2026-10-12 23:18] [run 11688] heartbeat
  [2026-10-12 23:19] [run 11688] heartbeat
  [2026-10-12 23:20] [run 11688] heartbeat
  [2026-10-12 23:22] [run 11688] heartbeat
  [2026-10-12 23:23] [run 11688] heartbeat
  [2026-10-12 23:24] [run 11688] heartbeat
  [2026-10-12 23:25] [run 11688] heartbeat
  [2026-10-12 23:26] [run 11688] heartbeat
  [2026-10-12 23:27] [run 11688] heartbeat
  [2026-10-12 23:28] [run 11688] heartbeat
  [2026-10-12 23:29] [run 11688] heartbeat
  [2026-10-12 23:30] [run 11688] heartbeat
  [2026-10-12 23:31] [run 11688] heartbeat
  [2026-10-12 23:32] [run 11688] heartbeat
  [2026-10-12 23:33] [run 11688] heartbeat
  [2026-10-12 23:34] [run 11688] heartbeat
  [2026-10-12 23:35] [run 11688] heartbeat
  [2026-10-12 23:36] [run 11688] heartbeat
  [2026-10-12 23:37] [run 11688] heartbeat
  [2026-10-12 23:38] [run 11688] heartbeat

Runs (1):
  #11688 running      @workersql  active  2026-10-12 23:01
