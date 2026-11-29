- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 46s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:49, gerados por máquina: valem mais que números escritos à mão)
```
 .../mobile/__tests__/MobileHeader.titulos.test.tsx | 40 ++++++++++++++++++----
 1 file changed, 33 insertions(+), 7 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 106 passed (106)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: integrar — sem risco detectado

Especialista: Hugo (area-front-hooks)

# Lote B11-comp-resto-35 (SYNC20-49) — resolvido

## Concluí
Os 35 paths do lote (nenhum deles da inbox: a inbox é B16–B18) fecham assim: **produção toda na dia** e **1 dos 17
testes na versão da origin** (o único que fica verde contra a produção resultante sem trazer andaime de recurso que a
dia não tem). Nada ficou aberto neste cartão. Aceite do cartão cumprido: suíte do lote verde + typecheck 0.

## O que mudou e por quê
- `src/components/mobile/__tests__/MobileHeader.titulos.test.tsx` — versão da origin (53 → 106 casos: um `it.each` a
  mais que confere "sem hífen / inicial maiúscula" por id do catálogo, e o mesmo teste de rótulo passa a usar `toBe` em
  vez de `toHaveTextContent`). Não usa mock de hook nenhum; fica 106 × 106 verde contra a produção da dia.

## Como resolvi
Fusão de três vias arquivo a arquivo (base do merge `7a15852791`, `dia/2026-10-17`, `origin/main`), conflito sempre
resolvido pelo lado dia; o lado limpo foi lido hunk a hunk e só entrava se fosse autocontido na dia. Crivo de cada
candidato: `tsc -b --force` com o candidato aplicado, suíte do lote com o candidato aplicado, e leitura do hunk.
Direção do cartão seguida: components = dia é a base (padrão B09). Este cartão é resolução de merge, não correção: a
prova é o aceite do cartão (suíte verde + typecheck 0), não vermelho→verde — o único arquivo alterado é um teste, e
ele já era verde na dia.

## Produção (18 paths): todos na dia, com a razão medida de cada candidato reprovado
- `errors/ErrorBoundary.tsx` — não é lacuna: a dia já chama `hasExhaustedChunkReloads()` (arquivo:211, ramo do
  `StaleBundleNotice`); o hunk da origin só separa a mensagem de `log.warn` em dois ramos (orçamento esgotado ×
  cooldown), texto que a dia cobre com uma mensagem única.
- `gamification/AchievementsSystem.tsx` — tsc vermelho: `Property 'achievementsTotal' does not exist` no retorno de
  `useAgentGamification` da dia (arquivo:27).
- `gamification/TrainingMiniGames.tsx` — tsc vermelho: `'creditMiniGameXp' does not exist` (arquivo:26),
  `Property 'xpReward' does not exist on type 'Game'` (:109) e `handleGameComplete` de 2 args contra o contrato de 1
  (:118–120); com a produção da origin a suíte da dia fica vermelha (2 falhas em TrainingMiniGames.speed-typing).
- `gmail/GmailInboxView.tsx` — tsc vermelho: `EmailThreadListQueryWithStatus` e `EmailThreadStatusFilter` não são
  exportados por `@/hooks/integrations/useGmail` da dia (:10) — é a paginação de servidor da origin; com a produção da
  origin a suíte da dia fica vermelha (6 falhas em GmailInboxView.test).
- `integrations/GmailIntegrationCard.tsx` — tsc vermelho: `Cannot find module '@/hooks/integrations/useGmailDataPurge'`
  (:14) e `Parameter 'data' implicitly has an 'any' type` (:151).
- `integrations/GoogleCalendarIntegration.tsx` — o hunk da origin troca `<Switch … disabled />` por
  `<Switch … aria-label="Sincronização automática" />`: aplicá-lo reabilita o controle que a dia entrega desabilitado.
- `layout/Sidebar.tsx` — o hunk da origin mapeia o badge de `'team-chat'` para `teamsBadge`; a dia usa
  `emailUnread.count` para `'email-chat'`. Canal de menu da origin, sem contraparte na dia.
- `layout/SidebarNavItem.tsx` — a dia está à frente: tem `const { prefetch } = usePrefetchOnHover();` e
  `onMouseEnter={handleMouseEnter}` (prefetch ao passar o mouse); a versão da origin não os tem.
- `leaderboard/Leaderboard.tsx` — a dia está à frente: importa `Trophy, RefreshCw, ChevronRight, AlertCircle` (estado
  de erro/vazio); a origin importa só `Trophy, RefreshCw`.
- `mobile/MobileDrawerMenu.tsx` — a origin troca o `try { JSON.parse(localStorage.getItem(...)) } catch` da dia por
  `safeGetJSON`/`safeSetJSON` de `@/lib/safeStorage` (existe na dia). É troca de helper, não lacuna: a dia já trata
  JSON inválido no `try/catch`; o módulo está fora do lote.
- `mobile/MobileShell.tsx` — o hunk da origin monta o item de menu com `teamsUnread` (badge de `'team-chat'`); a dia
  não tem esse canal — mesma razão da `Sidebar`.
- `monitoring/hooks/types.ts` — a origin acrescenta `MonitoringErrors` + `motivoDeErro()`; recurso de erro por fonte
  que a dia **não tem** (varredura `git grep motivoDeErro|MonitoringErrors|nextErrors -- src/components/monitoring` →
  vazio). Fica fora pelo teto do cartão: os consumidores (tela de monitoramento) estão fora do lote.
- `monitoring/hooks/useEvolutionMonitoring.ts` — a origin devolve `errors`/`lastUpdatedAt` (depende do recurso acima);
  a dia devolve `availabilityLogs`/`healthLogsTruncated`.
- `monitoring/hooks/useMonitoringData.ts` — idem: a origin preenche `nextErrors` por fonte com `motivoDeErro`; a dia
  não tem o canal de erro por fonte.
- `multiplix/MultiplixView.tsx` — tsc vermelho: `fetchMultiplixDispatchesPage` não é exportado por
  `useMultiplixDispatches` (:24) e `rows`/`total` não existem em `MultiplixDispatch[]` (:187–188); com a produção da
  origin a suíte da dia fica vermelha (3 falhas em MultiplixView.disparos-recentes).
- `queues/QueueCard.tsx` — o hunk da origin põe `${queue.name}` dentro do `aria-label` de remover; o teste da dia
  `queues/__tests__/QueueCard.a11y.test.tsx:89` e `:111` exige o nome EXATO (`'Remover Ana Souza da fila'`) — o hunk
  quebraria a suíte da dia.
- `queues/QueuesComparisonDashboard.tsx` — a dia está à frente: embrulha a tabela em `<div className="overflow-x-auto">`;
  a versão da origin não tem o contêiner.
- `payments/PaymentLinksView.tsx` — apagado na dia de propósito (`1dd639b7d6 fix(pagamentos): remove modulo de links de
  pagamento`); a alteração da origin não ressuscita o arquivo.

## Testes (17 paths)
- Na versão da origin (1): `mobile/__tests__/MobileHeader.titulos.test.tsx` — 106 × 106 casos verdes contra a produção
  da dia, sem mock de hook que a dia não tenha.
- Na dia mesmo passando, porque trazem andaime de recurso que a dia não tem (4): `TrainingMiniGames.speed-typing` mocka
  `creditMiniGameXp` (#267) e `NotificationSettingsPanel.a11y` / `.restaurar` / `.sons.a11y` mockam
  `@/hooks/system/useConnectionAlertPreferences` (PD-38, ausente na dia) — mantê-los seria teste afirmando
  comportamento que a dia não tem.
- Na dia por falharem contra a produção da dia (12): `AchievementsSystem`, `GmailInboxView`, `GroupsView.broadcast`,
  `GroupsView`, `Sidebar`, `SidebarNavItem.a11y`, `idsMortosNaNavegacao` (nem monta: 0 teste), `MobileShell.notificacoes`,
  `MobileShellSearch`, `VoiceDictationButton.session`, `MultiplixView.disparos-recentes`, `fundacaoVisual`.

## Mapa de dependência (o que este lote não consegue trazer sozinho)
- `useAgentGamification` da origin (`achievementsTotal`, `creditMiniGameXp`, `Game.xpReward`) — fora do lote (hooks).
- `useGmail` da origin (`EmailThreadListQueryWithStatus`, `EmailThreadStatusFilter`) e
  `@/hooks/integrations/useGmailDataPurge` — fora do lote.
- `useMultiplixDispatches` da origin (`fetchMultiplixDispatchesPage`, retorno `{rows,total}`) — fora do lote.
- `@/hooks/system/useConnectionAlertPreferences` (PD-38) — não existe na dia (o B09 registrou o mesmo achado).
- lado de menu da origin (`teamsUnread` / badge de `'team-chat'` em `Sidebar` e `MobileShell`) — canal fora do lote.
- recursos da origin sem contraparte na dia, candidatos a cartão próprio: erro por fonte no monitoring
  (`types.ts` + `useEvolutionMonitoring` + `useMonitoringData`) e `safeGetJSON`/`safeSetJSON` no `MobileDrawerMenu`.

## Prova
- typecheck: `npx tsc -b --force` → 0 linha `error TS`.
- suíte do lote: `npx vitest run <17 arquivos do lote>` → `Test Files 17 passed (17)` / `Tests 203 passed (203)`.
- candidato reprovado (produção): os 17 candidatos de produção da origin aplicados de uma vez → `tsc` 14 erros TS em 6
  arquivos; aplicados um a um, `TrainingMiniGames` deixa 2 testes da dia vermelhos, `GmailInboxView` 6 e
  `MultiplixView` 3.
- nenhum caso perdido no teste adotado: `MobileHeader.titulos` dia × origin → 53 × 106, os dois lados verdes.
- conflito: `git grep -e '^<<<<<<< ' -e '^>>>>>>> '` nos 35 paths → vazio.
- lint-ratchet no commit: `Novas=0` (nenhuma dívida nova).

## O que NÃO fiz e por quê
- Não trouxe produção da origin: todo candidato depende de arquivo de outro lote, reabilita controle que a dia desliga
  ou quebra teste da dia (medido acima).
- Não toquei em arquivo fora do lote; nenhum path do lote é da inbox.
- Não abri cartão para os dois recursos da origin sem contraparte na dia (erro por fonte no monitoring e storage seguro
  no drawer): registrados no mapa de dependência para o coordenador decidir a trilha.
- Não fiz `git merge` real nem push (o cartão manda parar no gate).
