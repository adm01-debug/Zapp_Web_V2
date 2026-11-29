- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 42s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:48, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/chatbot/ChatbotFlowsView.tsx        |  25 ++-
 .../connections/ConnectionDisconnectDialog.tsx     |  32 ++-
 .../connections/NumberReputationMonitor.tsx        |  55 +++--
 .../__tests__/NumberReputationMonitor.test.tsx     |  67 ++++++-
 .../contacts/ContactActivityTimeline.tsx           | 221 +++++++++++++--------
 .../dashboard/war-room/WarRoomQueueRow.tsx         |   4 +-
 .../docs/__tests__/SystemFeaturesView.test.tsx     |  16 ++
 src/components/docs/featuresSectionsData.ts        |   4 +-
 src/components/email/EmailChatInbox.tsx            |  60 +++++-
 9 files changed, 374 insertions(+), 110 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 12 passed (12)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:requireRole|isAdmin|

Especialista: Íris (area-front-componentes)

## O que mudou e por quê
Fusão do lote B10 (35 arquivos de src/components) sobre a base dia, trazendo da
origin só os hunks autocontidos (dependência já presente na dia) e mantendo a dia
onde a divergência é de implementação. `git diff --stat` = 9 arquivos.

- war-room/WarRoomQueueRow.tsx: `motion-safe:animate-pulse` e `aria-label` no
  indicador de fila — movimento seguro e rótulo acessível que faltavam na dia.
- connections/NumberReputationMonitor.tsx: guarda por papel (useUserRole) e os
  estados de erro/vazio do monitor; o test da origin entrou junto.
- connections/ConnectionDisconnectDialog.tsx: props aditivas `pending` e
  `errorMessage` (default preserva o comportamento anterior).
- chatbot/ChatbotFlowsView.tsx: confirmação de exclusão de fluxo em AlertDialog
  (o clique passou de `deleteFlow.mutate` para abrir o diálogo).
- contacts/ContactActivityTimeline.tsx: estado de erro, `role="region"` e os
  limites de consulta da origin.
- email/EmailChatInbox.tsx: busca global no cabeçalho e refetch de threads.
- docs/featuresSectionsData.ts + SystemFeaturesView.test.tsx: catálogo sem
  etiquetas de contato (contacts.tags / ai_conversation_tags).

## Prova
- verde: `npx vitest run` nos módulos tocados → `Test Files 53 passed | 1 skipped (54); Tests 251 passed | 5 todo (256)`.
- verde: `npx vitest run src/components/contacts` → `Test Files 45 passed (45); Tests 333 passed (333)`.
- verde: `npx vitest run src/components/chatbot/__tests__ src/components/connections` → `Test Files 18 passed | 1 skipped (19); Tests 93 passed | 5 todo (98)`.
- verde: `npx vitest run src/components/docs/__tests__/SystemFeaturesView.test.tsx src/components/connections/__tests__/NumberReputationMonitor.test.tsx src/components/__tests__/y17Selos.contraste.test.tsx` → `Test Files 3 passed (3); Tests 24 passed (24)`.
- verde: `npx tsc -b --force` → exit 0, nenhum erro.

## O que NÃO fiz e por quê
Ficou na dia (não autocontido nesta base ou divergência de implementação),
registrado no corpo do commit e mapeado:
- catalog/catalogExport.ts + testes Y29 e catalogExport: a origin remove as
  primitivas de export; a dia mantém o gate por permissão (can_download) — é
  escolha de implementação da dia.
- connections/ConnectionCard, ConnectionsView e InstanceSettings*: dependem do
  estado `disconnecting`, do sonner e da remoção de `findLabels` do hook.
- chatbot/ChatbotFlowEditor e a parte de aviso do ChatbotFlowsView: o módulo
  ChatbotHonestNotice não existe na dia.
- ContactsView (a origin remove o MotionConfig de movimento reduzido que a dia
  tem) e ContactNotes (refatora para useContactNotes).
- dashboard/DashboardView, SentimentHelpers e SentimentAlertsDashboard: dependem
  de @/hooks/dashboard/useSentimentTrend e dos widgets.
- diagnostics/DiagnosticsView: depende de SystemHealth.lastHealthCheckAt/
  healthCheckLogs e ConnectionStatus.last_health_check/health_response_ms
  (tipos ainda ausentes na dia — comprovado: tsc apontou TS2339 nesses campos).

Estados da tela alterada: vazio, carregando e erro conferidos nos componentes
tocados (NumberReputationMonitor, ContactActivityTimeline, EmailChatInbox).
