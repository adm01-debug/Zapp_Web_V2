# O que existe em `src/` e nao esta ligado ao sistema — 14/12/2026

> Varredura de alcancabilidade de modulos a partir das entradas reais do app, classificacao de cada achado com evidencia e ligacao ponta a ponta do que era feature perdida.
> Lista completa, item a item: [`itens.csv`](./itens.csv) (131 linhas).

| | |
|---|---|
| Commit medido | `2c1c81d3` |
| Data | 2026-12-14 |
| Arquivos em `src/` | 4.413 |
| Arquivos em `src/` fora de teste | 2.121 |
| Alcancaveis a partir de `src/main.tsx` | 1.994 |
| **Orfaos** | **131** |
| Alcancaveis so atraves de barril (`index.ts`) | 79 |

**O que isso quer dizer em uma linha:** de 2.121 arquivos de produto, 131 (6,2%) nao sao alcancados por nenhum caminho real de execucao. Apenas **2** eram feature pronta e desligada. Somando 1 rota registrada sem nenhum link (que nao entra na contagem de orfaos, porque o roteador a importa), foram **3 itens tratados** nesta rodada. O resto e sedimento de refatoracao: versao antiga convivendo com a viva.

---

## 1. Por situacao

| Situacao | Itens | O que fazer |
|---|---:|---|
| Feature perdida — feita e nunca ligada | 2 | Ligar de ponta a ponta — **feito nesta rodada** |
| ↳ mais 1 rota registrada sem nenhum link (nao conta como orfao: o roteador a importa) | 1 | Ganhou entrada na interface — **feito nesta rodada** |
| Duplicata — existe versao viva fazendo o mesmo | 47 | So relatorio. Nao apagar sem ler a versao viva |
| Morto — sem proposito atual | 50 | So relatorio. Candidato a limpeza futura |
| **Morto, mantido por decisao registrada** | **7** | **Nao apagar.** A variante orfa foi avaliada e recusada por um motivo escrito no C16 |
| Intencional — tipo, mock, utilitario de teste | 20 | Nada. Existe de proposito |
| Em PR aberta de outro agente | 5 | Nao tocar. Ja ha PR aberta nesses arquivos |
| **Total** | **131** | |

### Reconferencia de 23/12/2026 — categoria `C-MANTIDO`

Sete arquivos sairam de B e C para `C-MANTIDO` depois da reconferencia do dono contra `docs/pendencias/ca-digo-morto-de-ui-c16.md`: para eles ja existe decisao registrada de **manter sem ligar**, com motivo escrito. "Tem versao viva" nao significa "a orfa pode sair" — a orfa e a variante que foi avaliada e recusada.

| Arquivo | De | Motivo registrado no C16 |
|---|:--:|---|
| `src/components/effects/ParallaxContainer.tsx` | C | efeitos decorativos; nenhuma tela operacional pede parallax |
| `src/components/effects/ScrollEffects.tsx` | C | idem |
| `src/hooks/ui/useParallax.ts` | C | utilidade publica com teste proprio |
| `src/hooks/ui/usePrefetchOnHover.ts` | C | desligado de proposito: `layout/__tests__/SidebarNavItem.prefetch.test.tsx` prova que o menu nao deve disparar `prefetchQuery` |
| `src/hooks/chat/useMessageStatus.ts` | B | ligar criaria segunda fonte para o mesmo estado; a bolha ja desenha por `MessageStatusIcon` (`MessageBubble.tsx:396`) |
| `src/hooks/team-chat/useTeamPresence.ts` | B | presenca ja entregue por `useAgentPresenceMap` (`hooks/crm/useAgentPresence.ts:191`) |
| `src/components/inbox/AIToolsPopover.tsx` | B | duplicado ponta a ponta pelo `AiTab` |

A mesma reconferencia confirmou a classificacao **C** de `src/components/dashboard/MetricComponents.tsx`, que o C16 dava como falso positivo: medido em `origin/main`, `grep -rn "MetricComponents" src` e `grep -rn "from '@/components/dashboard/metrics'" src` devolvem **0 importadores**, entao a ilha `MetricComponents.tsx` + `dashboard/metrics/*` so importa a si mesma.

### Reconferencia de 23/12/2026 — re-scan na main e os 8 arquivos novos

Re-scan em `origin/main` no commit `8da90c0024`: **136 orfaos** de 2.177 arquivos de produto (4.527 em `src/`, 2.045 alcancaveis). O numero muda porque a `main` ganhou 114 arquivos em nove dias, nao porque algo regrediu:

```
SAIRAM (3):   src/hooks/auth/useSecureProfile.ts             <- item A, LIGADO
              src/components/inbox/chat/dialogKeys.ts         <- estava em PR aberta, ligado
              src/components/talkx/help/recordTalkXHelpView.ts
ENTRARAM (8): 7 de vendor/promo-tarefas + hooks/integrations/useMultiplixDraftAutosave.ts
131 - 3 + 8 = 136
```

Os 8 que entraram estao classificados neste CSV: **1 B** e **7 D**, nenhum A.

- `hooks/integrations/useMultiplixDraftAutosave.ts` — **B**. A tela viva ja faz o autosave inline: `MultiplixView.tsx:201` declara `autosaveEstado` com `'ocioso' | 'salvando' | 'salvo' | 'erro'` e `:202` o `autosaveEm`; o hook orfao usa `'idle' | 'saving' | 'saved' | 'error'` (linha 30). Ligar criaria segunda fonte para o mesmo estado. O ponto de ligacao esta em tres PRs abertas (#4433, #4447 e #4401 tocam `MultiplixView.tsx`).
- Os outros 7 sao a ilha do **modulo vendorizado `promo-tarefas`** — **D**. Os proprios cabecalhos dizem o que sao: "a fonte que qualquer sistema fora do Zapp registra para ligar o modulo ao proprio banco", "a vitrine para o sistema que adota o modulo ver as pecas juntas" e "dados de DEMONSTRACAO". O ponto de entrada da ilha, `vendor/promo-tarefas/index.ts`, ja estava na lista como em PR aberta (#3869).

## 2. Por area

| Area | Itens | A | B | C | C-MANT | D | Em PR |
|---|---:|---:|---:|---:|---:|---:|---:|
| Barris index.ts de hooks (sem consumidor) | 24 |  |  | 24 |  |  |  |
| Infra de front (hooks de sistema/UI) | 18 |  | 12 | 3 | 2 | 1 |  |
| Inbox e conversas | 14 | 1 | 10 | 1 | 2 |  |  |
| Tarefas (vendor promo-tarefas) | 11 |  | 1 | 6 |  | 3 | 1 |
| Performance e efeitos | 10 |  | 4 | 3 | 2 | 1 |  |
| Teste e mocks | 9 |  |  |  |  | 9 |  |
| Dashboard e widgets | 8 |  | 3 | 3 |  | 1 | 1 |
| Bibliotecas e utilitarios | 8 |  | 2 | 3 |  | 3 |  |
| Copiloto e IA | 6 |  | 4 | 2 |  |  |  |
| Design system (ui/) | 5 |  | 3 | 2 |  |  |  |
| Analytics | 3 |  | 2 |  |  | 1 |  |
| CRM | 3 |  | 1 | 1 |  | 1 |  |
| Configuracoes e perfil | 2 | 1 | 1 |  |  |  |  |
| Talk X | 2 |  |  |  |  |  | 2 |
| Casca do app (raiz de components/) | 2 |  | 2 |  |  |  |  |
| Chat interno da equipe | 2 |  |  | 1 | 1 |  |  |
| Servicos e integracoes | 2 |  | 1 | 1 |  |  |  |
| Chamadas e voz | 1 |  |  |  |  |  | 1 |
| Contatos e segmentos | 1 |  | 1 |  |  |  |  |

O maior bloco unico nao e feature nenhuma: sao **24 arquivos `src/hooks/<area>/index.ts`** — barris de re-export que ninguem importa. Cada um existe para ser o "ponto de entrada" da sua pasta, mas o codigo vivo importa sempre o hook direto. Re-export em barril nao conta como uso nesta medicao, e por isso eles aparecem.

## 3. O que depende de decisao sua

Tres itens. Nenhum outro dos 131 precisa de voce.

### 3.1 Navegacao por teclado nas mensagens — PR #3985, **rascunho, aguardando voce**

O hook `src/hooks/chat/useChatKeyboardNavigation.ts` esta pronto no repo (j/k, setas, Enter para responder) e nunca foi montado. Liguei, achei e corrigi dois bugs dentro dele, e depois **rebaixei a propria PR a rascunho** por um motivo de arquitetura:

- `src/hooks/ui/useGlobalKeyboardShortcuts.ts:203` registra `keydown` em **fase de captura** com `preventDefault` + `stopPropagation`: e o dono unico do teclado no app.
- `src/hooks/shortcuts/defaultShortcuts.ts:67-83` (decisao E16 do repo) cita `useChatKeyboardNavigation` **pelo nome** como caminho fixo fora do registry, e por isso tira esses atalhos da tela de remapeamento.
- Ligar o hook como esta cria um segundo dono do teclado, com teclas que **Configuracoes > Atalhos nao remapeia**. Pelo AGENTS.md isso e mudanca de arquitetura: PR fica aberta e o dono decide.

As tres saidas estao no [comentario da PR](https://github.com/adm01-debug/Zapp_Web_V2/pull/3985). Recomendacao: **mergear so os dois bugs corrigidos** e refazer a navegacao pelo registry depois.

Os dois bugs ja corrigidos no hook, que existem hoje na `main` e so nao aparecem porque ninguem o monta:

| Bug | Onde | Efeito se alguem montasse o hook |
|---|---|---|
| `switch` casava `case 'k'`/`'j'` com Ctrl pressionado | `useChatKeyboardNavigation.ts:36-42` | Sequestrava o **Ctrl+K da busca global** |
| `Esc` tirava o foco do campo de digitacao | mesmo arquivo, bloco do Escape | O atendente perdia o compositor no meio da frase; o `Esc` e do compositor (`useChatPanelHandlers.ts:536-540`) |

### 3.2 Deploy de producao travado na Vercel — infra, depende de voce

Confirmado por medicao direta, nao por suposicao. A propria `main` esta com os dois status do Vercel vermelhos agora:

```
$ gh api repos/adm01-debug/Zapp_Web_V2/commits/main/status
failure  Vercel - zapp-web-v2  Deployment was blocked
failure  Vercel - zapp_web_v2  Deployment failed.
```

Toda PR herda essas duas falhas. Nao e de nenhuma delas e nao da para corrigir de dentro de uma PR — e configuracao/conta do projeto na Vercel. O `CI Gate` nao depende do Vercel (`.github/workflows/ci.yml:475`), entao o merge no GitHub continua acontecendo; **o que nao acontece e o deploy chegar ao ar**.

Consequencia pratica para esta auditoria: as features ligadas entram na `main`, mas a confirmacao de "deploy no ar" fica pendente enquanto o Vercel estiver bloqueado.

### 3.3 Baselines visuais de Contatos desatualizadas na `main`

O job `E2E Tests (Playwright)` reprova em toda PR com as mesmas duas comparacoes — `contacts-table-light.png` e `contacts-table-dark.png` (`2 failed · 137 passed`), em `e2e/.../contacts...:166`. A automacao do proprio repo ja abriu a **PR #3961** para regerar exatamente esses PNGs. Enquanto ela nao entra, toda PR nasce com E2E vermelho sem culpa propria. Nao mexi: e PR de outro agente.

---

## 4. Os tres itens tratados, e onde foram ligados

### entrada-instalar-app

| | |
|---|---|
| Tipo | rota registrada sem link |
| Arquivo orfao | `src/pages/Install.tsx (rota AppRoutes.tsx:104)` |
| PR | https://github.com/adm01-debug/Zapp_Web_V2/pull/3984 |
| Estado | **PR ABERTA — merge automatico armado, CI na fila** |
| Ponto de ligacao | `src/components/security/DevicesPanel.tsx:101 (navigate(/install))` |
| Prova | git grep do link em origin/main = vazio; na branch = 1 linha |
| Checks rodados | typecheck novas=0; eslint exit 0; lint-ratchet novas=0; vitest security 4 arquivos/9 testes |

### meus-dados-perfil

| | |
|---|---|
| Tipo | hook pronto nunca montado |
| Arquivo orfao | `src/hooks/auth/useSecureProfile.ts` |
| PR | https://github.com/adm01-debug/Zapp_Web_V2/pull/3986 |
| Estado | **PR ABERTA — merge automatico armado, CI na fila** |
| Ponto de ligacao | `src/components/settings/AppearanceSettings.tsx:93 -> src/components/settings/ProfileDataSettings.tsx` |
| Prova | re-scan na worktree da branch: 130 orfaos (-1), useSecureProfile orfao? false |
| Checks rodados | typecheck novas=0; eslint exit 0; lint-ratchet novas=0; vitest settings 49 arquivos/828 testes + hooks/auth 10/39 |

### navegacao-teclado-mensagens

| | |
|---|---|
| Tipo | hook pronto nunca montado |
| Arquivo orfao | `src/hooks/chat/useChatKeyboardNavigation.ts` |
| PR | https://github.com/adm01-debug/Zapp_Web_V2/pull/3985 |
| Estado | **AGUARDANDO APROVACAO DO DONO — convertida em rascunho por mim** |
| Ponto de ligacao | `src/components/inbox/ChatPanel.tsx:407 + MessageBubble.tsx:178 (data-keyboard-selected)` |
| Prova | re-scan na worktree da branch: 130 orfaos (-1), useChatKeyboardNavigation orfao? false |
| Por que nao mergeou | conflita com a decisao E16 (defaultShortcuts.ts:67-83 cita este hook pelo nome) e com o registry dono do teclado (useGlobalKeyboardShortcuts.ts:203, fase de captura): ligar cria segundo dono com teclas que Configuracoes > Atalhos nao remapeia = mudanca de arquitetura (AGENTS.md regra 8) |


### Estado das tres PRs em 14/12/2026, 02:55 UTC

| PR | O que entrega | Estado |
|---|---|---|
| [#3984](https://github.com/adm01-debug/Zapp_Web_V2/pull/3984) | Entrada para \`/install\` no painel de dispositivos | Aberta, merge automatico (squash) armado. Estava \`behind\` e foi atualizada com a \`main\` (novo head \`13255e5753\`), entao o CI reiniciou |
| [#3986](https://github.com/adm01-debug/Zapp_Web_V2/pull/3986) | Tela "Meus dados" em Configuracoes, ligando \`useSecureProfile\` | Aberta, merge automatico (squash) armado. Mesma atualizacao com a \`main\` (novo head \`f458aa10e0\`) |
| [#3985](https://github.com/adm01-debug/Zapp_Web_V2/pull/3985) | Navegacao por teclado + 2 bugs corrigidos no hook | **Rascunho, aguardando sua decisao** (secao 3.1). Head \`2f66a4fd09\`, que inclui a correcao da ancora do \`ESTADO.md\` |

Duas coisas atrasaram o merge das duas primeiras, e nenhuma e defeito delas:

1. **Fila do GitHub Actions do repo**: com 114 PRs abertas, a medicao as 02:50 UTC deu **26 runs na fila para 2 rodando**; o job \`Build\` da #3984 ficou \`queued\` por quase 40 minutos.
2. **\`mergeable_state=behind\`**: a protecao da branch exige \`strict=true\`, e a \`main\` recebeu o merge \`4b7fa4c0f5\` (PR #3978) no meio do caminho. Com CI verde ou nao, o merge automatico nao dispara enquanto a branch estiver atras. Atualizei as duas (regra do AGENTS.md: "PR \`BEHIND\` → atualize; nunca mexa no \`strict\`"), ao custo de reiniciar o CI.

## 5. Rotas registradas sem nenhum link que leve a elas

| Rota | Situacao |
|---|---|
| `/install` | A — pagina completa de instalacao PWA, nenhum link no app (AppRoutes.tsx:104) |
| `/multiplix` | D — redirect legado para /?view=multiplix (AppRoutes.tsx:185); a vista tem item de menu (navigation.service.ts:60) |

Das 20 rotas de `src/routes/AppRoutes.tsx`, so essas duas nao tinham caminho pela interface. `/install` virou o item A.1 e ganhou entrada; `/multiplix` e redirect legado e a vista ja tem item de menu (`src/services/navigation.service.ts:60`).

## 6. Como foi medido

```sh
# grafo de alcancabilidade a partir de src/main.tsx
node scan-orfaos.mjs                 # resolve alias @/, barris, import(), require, vi.mock
# validacao cruzada, com madge instalado fora do repo (npx falha com EOVERRIDE por conflito de postcss)
madge --orphans --extensions ts,tsx src
```

Criterio de orfao: arquivo de `src/` **com export** e inalcancavel a partir das entradas — inclui ilhas (orfao importado so por orfao) e arquivo usado so por teste ou story. **Re-export em `index.ts` nao conta como uso.**

Entradas consideradas: `src/main.tsx` -> `App` -> `src/routes/AppRoutes.tsx` (20 rotas), mais `import()` dinamico, referencias por string/glob e arquivos citados em config.

| Fonte | Resultado |
|---|---|
| Scanner proprio | 131 orfaos |
| `madge --orphans` | 49 orfaos fora de teste, **todos subconjunto dos 131** |
| Diferenca | os 82 extras sao ilhas e arquivos usados so por teste, que o `madge` nao classifica como orfao |

Cada item do CSV traz a saida do `grep` que confirmou o caminho e os exports.

### Re-scan final, por worktree de cada branch

| Branch | Orfaos | Prova |
|---|---:|---|
| `main` (2c1c81d3) | 131 | linha de base |
| `claude/feat-meus-dados-perfil-…` | 130 | `useSecureProfile` orfao? **false** |
| `claude/feat-teclado-mensagens-…` | 130 | `useChatKeyboardNavigation` orfao? **false** |
| `claude/feat-entrada-instalar-app-…` | 131 | Install.tsx nunca foi orfao (rota sem link); prova e o grep do link |

O re-scan tem de rodar **dentro da worktree da branch**: rodar `git checkout` no clone principal falha em silencio quando outra worktree segura a branch (`fatal: … already used by worktree`), e o numero volta 131 em todas — foi o que aconteceu na primeira tentativa.

---

## 7. Tabela completa — todos os 131 orfaos

Ordem: A, depois em PR aberta, depois B, C e D. Evidencia completa no [`itens.csv`](./itens.csv).

| # | Arquivo | Cat | Versao viva / PR | Evidencia (resumo) |
|---:|---|:--:|---|---|
| 1 | `src/hooks/auth/useSecureProfile.ts` | A | `src/components/settings/AvatarUpload.tsx:84-88 e :128-132 (grava profiles.avatar_url direto na tabela, sem a RPC) — cobre só a foto; nenhum caminho vivo grava nome/telefone/assinatura/aniversário do próprio usuário (admin edita os de terceiros em src/components/admin/useAdminData.ts:387-391 + AdminView.tsx:321)` | grep -rn 'useSecureProfile' src → só o próprio arquivo e o barrel src/hooks/auth/index.ts:8 (export * from './useSecureProfile'); nenhum componente importa o hook nem o barrel (grep "from '@/hooks/auth'" em src → 0 resul |
| 2 | `src/hooks/chat/useChatKeyboardNavigation.ts` | A | — | grep -rn 'useChatKeyboardNavigation' src --include=*.ts --include=*.tsx \| grep -v __tests__ → própria definição (:12), barril src/hooks/chat/index.ts:2 (barril sem nenhum importador) e um comentário em src/hooks/shortcut |
| 3 | `src/components/calls/DialPad.tsx` | EM_PR | — | arquivo alterado por PR aberta #3940 |
| 4 | `src/components/dashboard/DraggableWidgetContainer.tsx` | EM_PR | — | arquivo alterado por PR aberta #3950 |
| 5 | `src/components/talkx/help/recordTalkXHelpView.ts` | EM_PR | — | arquivo alterado por PR aberta #3934 |
| 6 | `src/components/talkx/TalkXHelp.tsx` | EM_PR | — | arquivo alterado por PR aberta #3934 |
| 7 | `src/vendor/promo-tarefas/index.ts` | EM_PR | — | arquivo alterado por PR aberta #3869 |
| 8 | `src/components/cognitive/FeatureSpotlight.tsx` | B | `src/components/onboarding/TourOverlay.tsx (+ OnboardingTour.tsx:80, ligado em src/pages/Index.tsx:7); para o InfoBanner, src/components/ui/alert` | ORFANATO: unico import em todo o src e o re-export irmao src/components/cognitive/ProgressiveDisclosure.tsx:8 (`export { FeatureSpotlight, InfoBanner } from './FeatureSpotlight';`), que por sua vez tambem e orfao (`grep  |
| 9 | `src/components/cognitive/ProgressiveDisclosure.tsx` | B | `src/components/dashboard/ProgressiveDisclosureDashboard.tsx (secoes por nivel, ligada via GamificationSection.tsx:49 -> DashboardView.tsx:324); para o tooltip, src/components/ui/tooltip` | ORFANATO: `grep -rn 'cognitive/' src --include=*.ts --include=*.tsx` -> VAZIO (ninguem importa a pasta). `grep -rn 'ProgressiveDisclosure' src \| grep -v __tests__` nao devolve nenhum import deste arquivo — todas as ocorr |
| 10 | `src/components/CommandPalette.tsx` | B | `src/components/ui/command-palette.tsx (montada por src/components/keyboard/CommandPaletteHost.tsx:32)` | grep -rn 'CommandPalette' src \| grep -v __tests__ -> este arquivo nao e importado por nenhum componente; o unico import e o teste src/hooks/ui/__tests__/preferencias-storage-bloqueado.test.tsx:37. O caminho vivo e outro: |
| 11 | `src/components/copilot/ObjectionCard.tsx` | B | `src/components/copilot/ObjectionHandlerCard.tsx` | grep -rn 'ObjectionCard' src \| grep -v __tests__ -> importado so por src/components/copilot/RadarPhase8Panel.tsx:9,102 (painel @deprecated, nao montado) e exportado pelo barrel index.ts:27-28 que ninguem importa; src/com |
| 12 | `src/components/copilot/RadarPhase10Panel.tsx` | B | `src/components/copilot/RadarPhase8to15Panel.tsx` | Arquivo auto-declarado morto, linhas 12-16: '@deprecated Superado por RadarPhase8to15Panel, que e o unico montado (via ChatInputArea). Speed-to-lead foi portado para la; termometro e sinais de compra ja estavam la. Este  |
| 13 | `src/components/copilot/RadarPhase8Panel.tsx` | B | `src/components/copilot/RadarPhase8to15Panel.tsx` | O proprio arquivo se declara morto, linhas 17-22: '@deprecated Superado por RadarPhase8to15Panel, que e o unico montado (via ChatInputArea). Battlecard e stall detector foram portados para la; este painel fica como refer |
| 14 | `src/components/copilot/SpeedToLeadAlert.tsx` | B | `src/components/copilot/RadarPhase8to15Panel.tsx (bloco inline linhas 138-152, via src/hooks/copilot/useSpeedToLead.ts)` | grep -rn 'SpeedToLeadAlert' src \| grep -v __tests__ -> so o proprio arquivo + barrel src/components/copilot/index.ts:17-18; grep "from '@/components/copilot'" src -> ZERO. Nao ha teste: ls src/components/copilot/__tests_ |
| 15 | `src/components/dashboard/metrics/AnimatedMetricCard.tsx` | B | `src/components/dashboard/GamificationEffects.tsx:64 (StatCardWithGamification) — mesmo trabalho: valor + badge de variação + sparkline + conquista; consumido de verdade em src/components/dashboard/DashboardWidgetRenderer.tsx:14 e :114 (widget 'stats')` | grep -rn 'AnimatedMetricCard' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (AnimatedMetricCard.tsx:8,27,30), o barril metrics/index.ts:1,7,11 e MetricComponents.tsx:6. MetricComponents. |
| 16 | `src/components/dashboard/metrics/GoalProgressRing.tsx` | B | `src/components/dashboard/overview/DashboardCard.tsx:309 (ProgressBar), usada em src/components/dashboard/GoalsDashboard.tsx:130 para 'Progresso Geral' das metas (GoalsDashboard é vivo: DashboardView.tsx:12 e :346). O próprio AnimatedMetricCard.tsx:107-116 já desenha barra de meta.` | grep -rn 'GoalProgressRing' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (:6,:15), metrics/index.ts:5,7,15 e MetricComponents.tsx:10 — e MetricComponents.tsx não tem importador algum. N |
| 17 | `src/components/dashboard/metrics/TrendIndicator.tsx` | B | `src/components/dashboard/SentimentHelpers.tsx:22, src/components/dashboard/AIStatsWidget.tsx:26 e src/components/sla/SLAHistoryDashboard.tsx:20 — três implementações próprias da mesma pílula, todas renderizadas.` | grep -rn 'TrendIndicator' src --include=*.ts --include=*.tsx \| grep -v __tests__ → este arquivo (:7,:15), metrics/index.ts:2,7,12, MetricComponents.tsx:7 (sem importador) e os dois irmãos órfãos que o consomem internamen |
| 18 | `src/components/ErrorBoundary.tsx` | B | `src/components/errors/ErrorBoundary.tsx (canonico; usado por src/App.tsx:4, src/providers/AppProviders.tsx:9, src/components/inbox/ConversationListSidebar.tsx:6, src/components/ui/error-boundary-retry.tsx:4)` | ORFANATO: `grep -rn "from '@/components/ErrorBoundary'" src e2e` -> VAZIO (ninguem importa o shim). No grep amplo de 'ErrorBoundary', todos os hits de producao apontam para outros arquivos: src/App.tsx:4, src/providers/A |
| 19 | `src/components/inbox/AIToolsPopover.tsx` | B | `src/components/inbox/chat/ChatToolPanels.tsx (importado por src/components/inbox/ChatPanel.tsx:18, abre por activeTool 'objections'/'university' vindo de ChatPanelHeader/ChatHeaderToolbar) e src/components/inbox/tabs/AiTab.tsx` | grep -rn 'AIToolsPopover' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (:16, :31). Zero importadores, zero testes. git log: criado no commit de massa d2e992a923, nunca mais tocado. Doc  |
| 20 | `src/components/inbox/chat/AIEnhanceButton.tsx` | B | `src/components/inbox/chat/AIRewriteButton.tsx — importado pelo caminho vivo em src/components/inbox/chat/ChatInputArea.tsx:19 e src/components/inbox/chat/ChatInputToolbars.tsx:5` | grep -rn 'AIEnhanceButton' src --include=*.ts --include=*.tsx \| grep -v __tests__ → própria definição (:4, :35, :41), DOIS usos vindos só do arquivo morto (src/components/inbox/chat/ChatMessageInput.tsx:15 e :199) e um c |
| 21 | `src/components/inbox/chat/ChatAssignedBar.tsx` | B | `src/components/inbox/chat/ChatPanelHeader.tsx:224-234 (chip com avatar + nome + aria-label 'Atribuído a X — clique para transferir', onClick={onOpenTransfer}); a ação também segue no menu ⋮ em ChatPanelHeader.tsx:367` | grep -rn 'ChatAssignedBar' src --include=*.ts --include=*.tsx \| grep -v __tests__ → própria definição (:7, :12), barril src/components/inbox/chat/index.ts:4 (barril sem importador) e — decisivo — src/components/inbox/Cha |
| 22 | `src/components/inbox/chat/ChatMessageInput.tsx` | B | `src/components/inbox/chat/ChatInputArea.tsx (importado por src/components/inbox/ChatPanel.tsx:24; trava de manutenção viva em ChatInputArea.tsx:40 e :176 via useMensagemBloqueadaPorManutencao)` | grep -rn 'ChatMessageInput' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (:29, :56, :61, :230) e o barril src/components/inbox/chat/index.ts:1. E o barril é morto: grep -rn "from '@/com |
| 23 | `src/components/inbox/chat/dialogKeys.ts` | B | `src/components/inbox/ChatPanel.tsx:193-198 (DialogKey/DialogState, com dialogReducer em :212 e initialDialogState em :206-209) e src/components/inbox/chat/ChatToolPanels.tsx:23 / ChatHeaderToolbar.tsx:8 (ActiveTool)` | grep -rn 'dialogKeys' src --include=*.ts --include=*.tsx \| grep -v __tests__ → NENHUMA linha, nem a do próprio arquivo (não há auto-referência). Nenhum import em lugar algum. A promessa do docstring é falsa: os três tipo |
| 24 | `src/components/inbox/chat/InputExtraTools.tsx` | B | `src/components/inbox/chat/ChatInputToolbars.tsx (SecondaryToolbar + TertiaryToolsMenu), importado em src/components/inbox/chat/ChatInputArea.tsx:28` | grep -rn 'InputExtraTools' src --include=*.ts --include=*.tsx \| grep -v __tests__ → própria definição (:23, :38, :42) e dois usos APENAS dentro do arquivo morto (src/components/inbox/chat/ChatMessageInput.tsx:16 e :135). |
| 25 | `src/components/inbox/copilot/InsightCard.tsx` | B | `src/components/inbox/copilot/LiveSuggestions.tsx` | grep -rn "copilot/InsightCard\|from './InsightCard'\|from '../InsightCard'" src -> 1 linha, e de teste: src/components/inbox/copilot/__tests__/BrindeMeter.test.tsx:10. Nenhum componente de producao importa. A versao viva e |
| 26 | `src/components/inbox/MessagePreview.tsx` | B | `src/components/inbox/chat/MarkdownPreview.tsx` | grep -rn "inbox/MessagePreview\|from './MessagePreview'\|from '../MessagePreview'" src -> ZERO linhas (nem teste). O unico grep que casa 'MessagePreview' em src aponta outros arquivos: src/components/inbox/InteractiveMessa |
| 27 | `src/components/inbox/tabs/ContactStatsStrip.tsx` | B | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` | grep -rn 'ContactStatsStrip' src --include=*.ts --include=*.tsx \| grep -v __tests__ -> so o proprio arquivo (linhas 6 e 31) e um COMENTARIO no substituto: src/components/inbox/tabs/journey/JourneyStatsHero.tsx:5 'substit |
| 28 | `src/components/performance/LazyRoutes.tsx` | B | `src/pages/lazyViews.ts (57 views via lazyWithRetry) + src/pages/ViewRouter.tsx + src/components/layout/ViewLoadingFallback.tsx` | Orfandade: `grep -rn 'LazyRoutes' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> so o barrel `src/components/performance/index.ts:2-3`. `grep -rn '\bLazyDashboardView\b' src e2e` -> so a propria linha :7 (ide |
| 29 | `src/components/performance/OptimizedImage.tsx` | B | `src/components/ui/avatar.tsx` | Orfandade: `grep -rn 'OptimizedImage' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> so a propria definicao (:6,:28,:42) e o barrel `src/components/performance/index.ts:4`. Idem `grep -rn '\bOptimizedAvatar\b |
| 30 | `src/components/performance/VirtualizedList.tsx` | B | `src/components/inbox/VirtualizedRealtimeList.tsx (tambem src/components/inbox/chat/ChatMessagesArea.tsx, src/components/multiplix/MultiplixView.tsx, src/components/talkx/TalkXContactSelector.tsx, src/components/catalog/ExternalProductCatalog.tsx)` | Orfandade: `grep -rn 'VirtualizedList' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> so a definicao (:7,:23,:29,:44,:45,:163,:164) e o barrel `src/components/performance/index.ts:5-6`. `grep -rn '\bVirtualiz |
| 31 | `src/components/settings/ConnectionAlertPreferences.tsx` | B | `src/components/notifications/NotificationTypeCards.tsx (ConnectionAlertPreferencesCard, linha 256)` | grep -rn 'ConnectionAlertPreferences' src \| grep -v __tests__ -> deste arquivo saem so auto-referencias (:13-15,:25,:67,:69); nenhum componente o importa. O unico import e o teste src/components/settings/__tests__/Connec |
| 32 | `src/components/ui/empty-states.tsx` | B | `src/components/ui/empty-state.tsx (EmptyState, 12 arquivos de producao: AgentsView.tsx:4, ConnectionsView.tsx:7, AiTab.tsx:29, ClientWalletView.tsx:1, TranscriptionsHistoryView.tsx:7, CopilotHelpQueue.tsx:7 ...) e src/components/ui/empty-states/ + src/components/ui/contextual-empty-states.tsx (usado em AgentsView.tsx:5)` | ORFANATO: `grep -rnE "from '@/components/ui/empty-states'\|from './empty-states'" src` -> VAZIO. Os 7 presets so aparecem definidos aqui (empty-states.tsx:135,144,153,162,171,175,179); os MESMOS nomes vivem e sao reexport |
| 33 | `src/components/ui/SkeletonList.tsx` | B | `src/components/ui/skeleton.tsx (Skeleton + SkeletonRegion + SkeletonList:101, importado por 96 arquivos de producao) e src/components/inbox/chat/motion/StaggerList.tsx` | ORFANATO: `grep -rn 'SkeletonList' src \| grep -v 'ui/SkeletonList.tsx'` -> o unico import deste caminho e de TESTE: src/components/ui/__tests__/skeleton-regiao-carregamento.test.tsx:5 (`import { SkeletonList as SkeletonL |
| 34 | `src/components/ui/use-toast.ts` | B | `src/hooks/ui/use-toast (canonico; 241 arquivos referenciam esse caminho, ex.: src/components/ui/toaster.tsx:1)` | ORFANATO: `grep -rn "ui/use-toast\|from './use-toast'" src` -> ninguem importa '@/components/ui/use-toast'; todos os hits de producao vao direto ao hook canonico: src/components/ui/toaster.tsx:1, src/components/effects/Ea |
| 35 | `src/hooks/analytics/usePerformanceOptimizations.ts` | B | `src/hooks/system/useNetworkStatus.ts, src/hooks/system/useIdleCallback.ts, useReducedMotion do framer-motion e src/components/performance/PerformanceMonitor.tsx (web vitals na tela)` | Esta explicitamente desligado no barrel: `src/hooks/analytics/index.ts:9: // export * from './usePerformanceOptimizations'; // Temporarily disabled to avoid conflicts`. `grep -rn 'usePerformanceOptimizations' src \| grep  |
| 36 | `src/hooks/analytics/useSentimentTrend.ts` | B | `src/hooks/dashboard/useSentimentTrend.ts — resolve o MESMO achado (janela inteira, fuso de SP, score ponderado, período anterior), mas pela RPC sentiment_trend (SECURITY INVOKER, agregação no servidor; cabeçalho :140-152 cita o achado HZ2-003) e é o que as 4 telas vivas consomem. Teste vivo: src/hooks/dashboard/__tests__/useSentimentTrend.rpc.test.tsx.` | grep -rn 'useSentimentTrend' src --include=*.ts --include=*.tsx \| grep -v __tests__ → TODOS os 6 consumidores apontam para o hook de dashboard/, nenhum para este: SentimentTrendChart.tsx:7,34, overview/SentimentTrendCard |
| 37 | `src/hooks/chat/useConversationHistoryTimeline.ts` | B | `src/hooks/chat/journey/useJourneyTimeline.ts (+ src/components/inbox/tabs/JourneyTab.tsx, montado por src/components/inbox/chat/ConversationTabContent.tsx:35-36 e :200)` | grep -rn 'useConversationHistoryTimeline' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (linha 384) e 3 COMENTÁRIOS que o citam (src/components/contacts/ContactActivityTimeline.tsx:67, s |
| 38 | `src/hooks/chat/useMessageStatus.ts` | B | `src/components/inbox/chat/messageUtils.tsx:26 (MessageStatusIcon) usado em src/components/inbox/chat/MessageBubble.tsx:396, alimentado por Message.status; a leitura rica de entrega está em src/components/inbox/chat/messageSendTimeline.ts (estadoDeEnvio/summarizeDeliveryProgress, usados em ChatPanel.tsx:30 e ConversationDeliverySummary.tsx:18)` | grep -rn 'useMessageStatus' src --include=*.ts --include=*.tsx \| grep -v __tests__ → UMA linha, a própria definição (src/hooks/chat/useMessageStatus.ts:12). Nem no barril src/hooks/chat/index.ts está. 1 teste (src/hooks/ |
| 39 | `src/hooks/chat/useSavedFilters.ts` | B | `src/hooks/inbox/useInboxFilterPresets.ts (+ tela src/components/inbox/InboxSavedFiltersMenu.tsx:32-46 e src/components/inbox/InboxFilters.tsx:28)` | grep -rn 'useSavedFilters' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (:43, :226) + o barril src/hooks/chat/index.ts:16 + um comentário em src/hooks/inbox/useInboxFilterPresets.ts:14. |
| 40 | `src/hooks/performance/useObservers.ts` | B | `src/hooks/chat/useFilesInfiniteScroll.ts e src/components/inbox/tabs/FileThumb.tsx (mesma mecanica, IntersectionObserver inline)` | `grep -rn 'useObservers' src \| grep -v __tests__` -> so `src/hooks/performance/index.ts:4` e `src/hooks/analytics/usePerformance.ts:3` (barris orfaos). `grep -rn '\buseIntersection\b' src e2e` -> :6, o uso interno em :38 |
| 41 | `src/hooks/system/useCRUD.ts` | B | `src/components/contacts/useContactsCRUD.ts + src/services/contact.service.ts (padrão vivo: hook de CRUD por domínio usando service + react-query + useActionFeedback, ex.: useContactsCRUD.ts:1-11, 95)` | grep -rn 'useCRUD' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só 3 linhas: src/hooks/system/index.ts:4 (barril), useCRUD.ts:34 (def), useCRUD.ts:192 (default export). Exports secundários também sem consumid |
| 42 | `src/hooks/system/useDuplicate.ts` | B | `src/hooks/integrations/useWhatsAppTemplates.ts:154 (handleDuplicate: abre o diálogo com cópia em rascunho, '<nome>_copy'), ligado em src/components/catalog/WhatsAppTemplatesManager.tsx:143 ('Duplicar <template>'); no Talk X a duplicação vive em src/components/talkx/kit/dialogPresets.ts:41 + templateActionsMenu.ts:26 + TalkXSegmentBuilder.tsx:336 ('duplicateGroup')` | grep -rn 'useDuplicate' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 2 linhas: src/hooks/system/index.ts:9 (barril) e useDuplicate.ts:12 (def). Único consumidor: src/hooks/__tests__/useDuplicate.test.tsx:22.  |
| 43 | `src/hooks/system/useIdleCallback.ts` | B | `src/hooks/performance/useTimingHooks.ts:93 (arquivo vivo — seus vizinhos useDebounce/useAnimationFrame são usados em src/components/talkx/TalkXSuppression.tsx:7, src/features/talk-me/useTalkMeQueue.ts:3 e src/hooks/performance/useMonitoring.ts:3); terceira cópia em src/hooks/analytics/usePerformanceOptimizations.ts:122` | grep -rn 'useIdleCallback' src --include=*.ts --include=*.tsx \| grep -v __tests__ → mostra TRÊS definições do mesmo nome: src/hooks/system/useIdleCallback.ts:10, src/hooks/performance/useTimingHooks.ts:93 e src/hooks/ana |
| 44 | `src/hooks/system/useInfiniteScroll.ts` | B | `11 hooks vivos fazem a mesma coisa por domínio com useInfiniteQuery: src/hooks/chat/useContactMedia.ts, src/hooks/chat/journey/useJourneyTimeline.ts (e useJourneyCalls/useJourneyEmails), src/hooks/team-chat/useTeamFiles.ts, src/hooks/integrations/useTalkXCampaignLogs.ts, useTalkXCampaignMessagesPage.ts, useTalkXCrm360Universe.ts, src/hooks/security/useContactAuditTrail.ts, src/hooks/gamification/useAgentGamification.ts` | grep -rn 'useInfiniteScroll' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 2 linhas: src/hooks/system/index.ts:13 (barril) e useInfiniteScroll.ts:13 (def). Único consumidor: src/hooks/__tests__/useInfiniteScro |
| 45 | `src/hooks/system/useSearch.ts` | B | `src/hooks/crm/useContactsSearch.ts:36 (busca de contatos com debounce + filtros, consumida por useContactsCRUD.ts:8) e src/components/inbox/useGlobalSearchData.ts (busca global do inbox, com src/hooks/system/useSearchHistory.ts:80)` | grep -rn 'useSearch' src --include=*.ts --include=*.tsx \| grep -v __tests__ → todos os hits são de OUTROS símbolos (useSearchParams do react-router, useSearchInsights, useSearchHistory); do arquivo em si só src/hooks/sys |
| 46 | `src/hooks/system/useSkillBasedAssign.ts` | B | `src/components/settings/SkillBasedRoutingSettings.tsx:132-165 (assignBySkill: mesmo RPC inline + entrega do contato que aguarda há mais tempo, com guarda repetida no UPDATE), renderizado em src/components/settings/SettingsView.tsx:295` | grep -rn 'useSkillBasedAssign' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 2 linhas: src/hooks/system/index.ts:37 (barril) e useSkillBasedAssign.ts:9 (def) — nenhum consumidor, nem teste próprio. O repo docu |
| 47 | `src/hooks/system/useSupabaseMutation.ts` | B | `src/hooks/ui/useActionFeedback.ts:8 (withFeedback: loading→success/error com toast, usado em src/components/contacts/useContactsCRUD.ts:95, src/components/settings/AvatarUpload.tsx:34, src/hooks/groups/actions.ts:92) + useMutation do @tanstack/react-query usado direto nas telas (ex.: src/components/settings/SkillBasedRoutingSettings.tsx:132)` | grep -rn 'useSupabaseMutation' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 4 linhas, todas internas: src/hooks/system/index.ts:38 (barril), useSupabaseMutation.ts:5 (getLogger), :31 (JSDoc @example), :36 (de |
| 48 | `src/hooks/team-chat/useTeamPresence.ts` | B | `src/hooks/crm/useAgentPresence.ts:191 (useAgentPresenceMap, tabela agent_presence) + src/components/team-chat/teamPresence.ts (presenceOf/PRESENCE_UI), consumidos em src/components/team-chat/TeamMemberProfileHeader.tsx:55 e src/components/team-chat/TeamMemberDetails.tsx:48; join em src/components/layout/AppShell.tsx:60` | grep -rn 'useTeamPresence\|PresenceUser\|team-presence' src e2e → só as 5 linhas do próprio arquivo; não está nem no barrel src/hooks/team-chat/index.ts (que exporta apenas teamChatTypes, queryKeys, useTeamChatMutations, u |
| 49 | `src/hooks/ui/useDeepLinks.ts` | B | `src/hooks/system/useNavigationHistory.ts (navegação por ?view= com histórico; navigateToView usado em ao menos 8 telas vivas — TalkXView.tsx:16, AdminCRMDashboard.tsx:23, useContactsCRUD.ts:10, EmailContactPanel.tsx:12, ContactSelectionStep.tsx:10, TalkXCampaignWizard.tsx:39, TalkXWizardDelivery.tsx:27; e ActiveCallBar.tsx:19 lê currentView dele)` | grep -rn 'useDeepLinks' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 2 linhas: src/hooks/ui/useDeepLinks.ts:7 (def) e src/hooks/ui/index.ts:10 (barril). Único consumidor: src/hooks/__tests__/useDeepLinks.test |
| 50 | `src/hooks/ui/useKeyboardShortcuts.ts` | B | `Pilha viva de atalhos: src/components/keyboard/GlobalKeyboardProvider.tsx:67 (registry useGlobalKeyboardShortcuts, montado em src/App.tsx:193), src/hooks/ui/useNavShortcuts.ts (AppShell.tsx:73), src/hooks/ui/useKeyboardNavigation.ts (src/pages/Index.tsx:76), src/hooks/ui/useCustomShortcuts.ts (KeyboardShortcutsSettings.tsx:47, KeyboardShortcutsDialog.tsx:73) e src/hooks/ui/useGlobalSearchShortcut.ts (RealtimeInboxView.tsx:260)` | grep -rn 'useKeyboardShortcuts' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só o barril src/hooks/ui/index.ts:18, o comentário de exemplo em index.ts:3, a def em :18 e o uso interno em :124 (dentro do própri |
| 51 | `src/hooks/ui/useLoadingState.ts` | B | `src/hooks/ui/useActionFeedback.ts:8 — mesmo papel (withFeedback: loading → success/error com toast), consumido por src/components/contacts/useContactsCRUD.ts:95, src/components/settings/AvatarUpload.tsx:34 e src/hooks/groups/actions.ts:92` | grep -rn 'useLoadingState' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 3 linhas, todas internas: src/hooks/ui/index.ts:19 (barril), useLoadingState.ts:24 (JSDoc) e :38 (def). 'getSkeletonType' e 'SkeletonCon |
| 52 | `src/lib/mentionText.ts` | B | `src/components/inbox/collaboration/InternalNotesPanel.tsx:69-89 (chegando pela tela por src/components/inbox/RealtimeCollaboration.tsx:135)` | grep -rn 'mentionText' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 0 resultado (zero, nem comentário); 1 hit em __tests__ (src/lib/__tests__/mentionText.test.ts). grep de splitMentionText\|normalizeMentionNam |
| 53 | `src/lib/runGuard.ts` | B | `src/hooks/admin/useSupervisorQueue.ts:109-205, src/hooks/business/useQueuesComparison.ts:30-41, src/hooks/queues/useQueueDetails.ts:123-226, src/hooks/crm/useContactSummaryNote.ts:34-55 (todos com a mesma guarda escrita inline)` | grep -rn 'runGuard' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 0 resultado. Os 3 hits restantes são um só teste: src/lib/__tests__/runGuard-simulation.test.ts:2 `import { createRunGuard } from '../runGuard' |
| 54 | `src/segments/segmentRules.ts` | B | `src/hooks/integrations/useTalkXSegments.ts (RULE_FIELDS:80, isRuleComplete:177, validação em :208-237) + describeRule vivo duplicado em src/components/talkx/TalkXSegments.tsx:931 e src/components/talkx/TalkXAudienceFilters.tsx:176` | grep -rn 'segmentRules' src --include=*.ts --include=*.tsx \| grep -v __tests__ → VAZIO; única ocorrência em todo o repo: src/segments/__tests__/segmentRules.test.ts:2 (import '../segmentRules'). grep dos exports: normali |
| 55 | `src/services/crm/singu-adapter.ts` | B | `src/hooks/crm/useExternalContact360Batch.ts (interface CRMBatchResult, linhas 18-26, e lookup() 53-58)` | grep -rn 'singu-adapter' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só auto-referências (singu-adapter.ts:15, :152 importando o próprio mock) e 2 menções em comentário de src/types/contactSingu.ts:65-66; 10 |
| 56 | `src/services/evolution.service.ts` | B | `src/hooks/evolution/useEvolutionMessaging.ts + src/hooks/evolution/useEvolutionApiCore.ts, expostos por src/hooks/integrations/useEvolutionApi.ts` | grep -rn 'evolution.service' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só 2 linhas: 'src/services/index.ts:9:export * from './evolution.service';' e o próprio @module do cabeçalho. grep dos 7 exports (getE |
| 57 | `src/vendor/promo-tarefas/hooks/tasks/useWorkItemDraft.ts` | B | `src/vendor/promo-tarefas/components/tasks/shared/WorkItemSheet.tsx` | WorkItemSheet.tsx:427-443 (vivo) ja monta o patch minimo campo a campo inline e rastreia alteracao (:359 `mudou`); o hook so seria unico no aviso remoteChanged, que trocar exigiria refatorar o painel de 724 linhas |
| 58 | `src/components/ai/ticketClassification.ts` | C | `src/components/ai/AutoTicketClassifier.tsx (so as constantes CATEGORIES/PRIORITY_MAP/getCategoryInfo, duplicadas inline; a tela esta em estado vazio por ordem de 12/10/2026)` | grep -rn 'ticketClassification\|groupTagsIntoTickets\|classifyTag\|derivePriority' src \| grep -v __tests__ -> fora do proprio arquivo so citacoes em COMENTARIO (src/components/inbox/ObjectionDetector.tsx:49 'limiares do der |
| 59 | `src/components/copilot/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 60 | `src/components/dashboard/MetricComponents.tsx` | C | `src/components/dashboard/metrics/index.ts (o barril de verdade do pacote; este arquivo é só um alias do caminho antigo)` | grep -rn 'MetricComponents' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 1 única linha, o próprio docstring (MetricComponents.tsx:2). Nenhum importador, nenhum import() dinâmico, nenhum teste. Sobra da refato |
| 61 | `src/components/dashboard/metrics/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 62 | `src/components/dashboard/metrics/MetricComparison.tsx` | C | — | grep -rn 'MetricComparison' src --include=*.ts --include=*.tsx \| grep -v __tests__ → só a própria definição (:6,:14), metrics/index.ts:4,7,14 e MetricComponents.tsx:9 — MetricComponents.tsx não tem importador. Nenhum con |
| 63 | `src/components/effects/ParallaxContainer.tsx` | C | `src/components/ui/motion.tsx (barril vivo: MotionFadeIn, StaggeredList, AnimatedCounter — 23 arquivos de producao importam) e src/hooks/ui/useParallax.ts` | ORFANATO: `grep -rn 'ParallaxContainer' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> so 3 linhas internas (ParallaxContainer.tsx:5,12,17). Grep dos demais exports (ParallaxImage\|ParallaxText\|ScrollReveal\|Sc |
| 64 | `src/components/effects/ScrollEffects.tsx` | C | `src/components/ui/micro-interactions/buttons.tsx (MagneticButton, RippleButton) e src/components/ui/motion/effects.tsx:8 (AnimatedCounter, equivalente do Counter)` | ORFANATO: `grep -rn 'ScrollEffects' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> VAZIO (nem o proprio arquivo se cita). `grep -rn "effects/ScrollEffects\|{ Counter\|Counter }"` -> VAZIO. Grep de cada export ( |
| 65 | `src/components/inbox/chat/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 66 | `src/components/performance/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 67 | `src/components/SearchInput.tsx` | C | `src/components/inbox/chat/ChatSearchBar.tsx (ligado em ChatPanel.tsx:524), src/components/contacts/AdvancedCRMSearch.tsx:59, src/components/crm360/DataExplorerTable.tsx:100 — todos com Input + debounce proprio` | ORFANATO: `grep -rn 'SearchInput' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> so as 5 linhas internas do proprio arquivo (:4,13,24,33,88); todo o resto sao variaveis locais chamadas `searchInput`/`setSearc |
| 68 | `src/components/ui/form.tsx` | C | `Nao ha equivalente vivo com a mesma API. O padrao vivo de formulario e Label + erro manual: src/components/settings/sla/SLARuleFormDialog.tsx:214-229 (react-hook-form + zodResolver, sem o primitivo)` | ORFANATO: `grep -rn "components/ui/form" src` -> o unico import e de TESTE: src/components/ui/__tests__/timers-unmount.test.tsx:24 (`import { Form, FormControl, FormField, FormItem, useFormField } from '@/components/ui/f |
| 69 | `src/hooks/analytics/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 70 | `src/hooks/auth/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 71 | `src/hooks/business/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 72 | `src/hooks/chat/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 73 | `src/hooks/communication/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 74 | `src/hooks/crm/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 75 | `src/hooks/crm/useVisibleAgents.ts` | C | `src/hooks/crm/useTeamProfiles.ts:8 (RPC get_team_profiles, SECURITY DEFINER — usada em src/components/team-chat/NewConversationDialog.tsx, src/components/agents/ConfigurePermissionsDialog.tsx, src/components/talkx/TalkXView.tsx etc.) e a própria RLS/RPCs do banco, que já aplicam get_visible_agent_ids server-side` | grep -rn 'useVisibleAgents' src → o próprio arquivo, o barrel src/hooks/crm/index.ts:18 e o teste src/hooks/crm/__tests__/useVisibleAgents.test.tsx; nenhum componente/página importa o hook nem o barrel (grep "from '@/hoo |
| 76 | `src/hooks/dashboard/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 77 | `src/hooks/evolution/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 78 | `src/hooks/gamification/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 79 | `src/hooks/gmail/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 80 | `src/hooks/groups/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 81 | `src/hooks/inbox/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 82 | `src/hooks/integrations/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 83 | `src/hooks/performance/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 84 | `src/hooks/performance/useDataOptimization.ts` | C | — | `grep -rn 'useDataOptimization' src \| grep -v __tests__` -> so `src/hooks/performance/index.ts:2` e `src/hooks/analytics/usePerformance.ts:5`, ambos barris tambem orfaos (`grep -rn "from '@/hooks/performance'" src` e `"f |
| 85 | `src/hooks/performance/useMonitoring.ts` | C | `src/components/performance/PerformanceMonitor.tsx (le performance.memory inline em :42-45; a tela 'performance' e a que o usuario ve)` | `grep -rn 'useMonitoring' src \| grep -v __tests__` -> fora dos homonimos de src/components/monitoring/hooks/, so `src/hooks/performance/index.ts:3` e `src/hooks/analytics/usePerformance.ts:4` (barris orfaos). `grep -rn ' |
| 86 | `src/hooks/reactions/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 87 | `src/hooks/realtime/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 88 | `src/hooks/shortcuts/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 89 | `src/hooks/sip/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 90 | `src/hooks/sla/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 91 | `src/hooks/sticker-picker/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 92 | `src/hooks/system/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 93 | `src/hooks/system/usePrefetch.ts` | C | `src/components/performance/HotRoutePrefetcher.tsx + hotRoutePrefetch.ts` | `grep -rn 'usePrefetch' src \| grep -v __tests__` -> alem dos homonimos (useResourcePrefetch:30, useDataOptimization:46, ui/usePrefetchOnHover:25), so o barrel `src/hooks/system/index.ts:20`, e ninguem importa `@/hooks/sy |
| 94 | `src/hooks/system/useResourcePrefetch.ts` | C | `src/components/performance/hotRoutePrefetch.ts + src/components/performance/HotRoutePrefetcher.tsx (prefetch de CHUNK, montado em src/pages/Index.tsx:31,138; auditoria em docs/audits/prefetch-views-quentes-2026-10-03.md)` | `grep -rn 'useResourcePrefetch' src \| grep -v __tests__` -> so o barrel `src/hooks/system/index.ts:23-32`, que ja documenta a colisao ('useResourcePrefetch exporta um hook usePrefetch diferente do de ./usePrefetch'). `gr |
| 95 | `src/hooks/team-chat/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 96 | `src/hooks/ui/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 97 | `src/hooks/ui/useParallax.ts` | C | — | grep -rn 'useParallax' src --include=*.ts --include=*.tsx \| grep -v __tests__ → src/hooks/ui/index.ts:22 (barril), useParallax.ts:15 (def) e :90 (useMouseParallax). 'useScrollReveal' e 'useSmoothScroll' só aparecem nas l |
| 98 | `src/hooks/ui/usePrefetchOnHover.ts` | C | `src/components/performance/hotRoutePrefetch.ts + HotRoutePrefetcher.tsx` | `grep -rn 'usePrefetchOnHover' src \| grep -v __tests__` -> so a propria definicao :25 (nem o barrel `src/hooks/ui/index.ts` o reexporta). Zero consumidores. Esta decidido em doc: `docs/pendencias/ca-digo-morto-de-ui-c16. |
| 99 | `src/hooks/ui/useSwipeGesture.ts` | C | `src/hooks/ui/useSwipeNavigation.ts:21 (swipe de borda para voltar/avançar, ligado em src/components/layout/AppShell.tsx:76) e src/hooks/ui/usePullToRefresh.ts — são os gestos de toque que o app realmente usa, mas fazem outra coisa (navegação/refresh, não ação por item de lista)` | grep -rn 'useSwipeGesture' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 2 linhas: src/hooks/ui/useSwipeGesture.ts:20 (def) e src/hooks/ui/index.ts:27 (barril). Não tem nem teste (ls src/hooks/__tests__ \| grep |
| 100 | `src/hooks/voice/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 101 | `src/i18n/team-chat.ts` | C | `src/components/team-chat/TeamChatPanel.tsx:114 e src/components/team-chat/TeamChatInputArea.tsx:149 (literais PT-BR direto no JSX); i18n oficial do app é src/i18n/index.ts` | grep -rn 'teamChatStrings\|TeamChatStringKey\|i18n/team-chat' src e2e → só as 2 linhas do próprio arquivo (src/i18n/team-chat.ts:2 e :77). Zero consumidores, inclusive em teste. As MESMAS strings estão hardcoded nos compon |
| 102 | `src/lib/a11y.ts` | C | `Nenhuma de fato. O candidato — useAnnouncer em src/components/a11y/a11yHooks.tsx:97-104 (que cria o próprio <div role="status" aria-live="polite"> em vez de usar os ids do A11yBoilerplate) — também tem 0 consumidor: grep -rn 'useAnnouncer()' src \| grep -v __tests__ → só a própria definição na linha 97` | Referência ZERO em todo o repositório, não só em src/: grep -rn "from '@/lib/a11y'\|lib/a11y'" src tests e2e → 0 resultado; grep -rn 'announceStatus\|announceAlert' src \| grep -v __tests__ → só as 2 declarações (a11y.ts:9  |
| 103 | `src/lib/chartColors.ts` | C | `src/lib/chart-theme.ts (fonte de verdade viva para gráficos, só tamanhos de fonte — e o cabeçalho dele declara que centralizar COR foi deliberadamente recusado)` | grep de CADA um dos 13 exports em src (fora do próprio arquivo e de __tests__) → 0 consumidores: CHART_COLORS 0, CHART_PALETTE 0, CHART_PALETTE_MINI 0, STATUS_PALETTE 0, SENTIMENT_PALETTE 0, CHART_GRADIENTS 0, getChartCo |
| 104 | `src/lib/zappSchemas.ts` | C | `Campanhas vivas são o Talk X (src/components/talkx/TalkXCampaignWizard.tsx, useCampaignEditor.ts, src/hooks/integrations/useTalkXCampaignList.ts etc.), com contrato próprio; importação viva usa outros diálogos (src/components/talkx/suppression/SuppressionImportDialog.tsx, TalkXTemplateImportDialog.tsx)` | grep -rn 'contatoSchema\|campanhaSchema\|zappImportTemplates\|zappFilterConfigs' src → 34 hits, TODOS em src/lib/__tests__/zappSchemas.test.ts, mais as 4 linhas de declaração no próprio arquivo (:3, :13, :24, :33). Zero con |
| 105 | `src/services/index.ts` | C | — | barril so de re-export; nenhum importador do proprio barril (scanner) — consumidores importam os modulos direto |
| 106 | `src/vendor/promo-tarefas/components/tasks/list/prazoCompleto.ts` | C | — | ilha: unico importador e taskRowCells.tsx, que tambem e orfao |
| 107 | `src/vendor/promo-tarefas/components/tasks/list/taskRowCells.tsx` | C | — | celulas (PriorityCell/DueCell/RemindCell/StatusCell) de uma Lista-em-tabela que nunca existiu: a lista viva TasksListMode.tsx renderiza WorkItemCard (cards), sem nenhuma dessas celulas; ligar = construir layout de tabela novo |
| 108 | `src/vendor/promo-tarefas/components/tasks/shared/DateLabel.tsx` | C | — | ilha: unico importador e taskRowCells.tsx, que tambem e orfao |
| 109 | `src/vendor/promo-tarefas/components/tasks/shared/TaskCheckbox.tsx` | C | — | zero importadores fora de teste |
| 110 | `src/vendor/promo-tarefas/hooks/tasks/useMyTasks.ts` | C | `src/vendor/promo-tarefas/hooks/tasks/useMyWorkItems.ts` | alias @deprecated que so re-exporta useMyWorkItems; zero importadores. CORRIGE o C-16, que diz `usado internamente por useMyWorkItems` — a direcao e a inversa (as 2 mencoes em useMyWorkItems.ts:566,569 sao comentario) |
| 111 | `src/vendor/promo-tarefas/hooks/tasks/workItemBoardGroups.ts` | C | — | zero importadores fora de teste |
| 112 | `src/components/a11y/KeyboardNavigation.tsx` | D | `src/components/a11y/a11yHooks.tsx e src/components/a11y/a11yComponents.tsx (alvos vivos, importados direto por WidgetConfigSheet.tsx:8); equivalentes de UI vivos: src/components/ui/skip-link.tsx:66 (SkipLinks) e src/components/ui/visually-hidden.tsx:79 (LiveRegion)` | ORFANATO do BARRIL: `grep -rn 'KeyboardNavigation' src \| grep -v __tests__` nao devolve nenhum import deste caminho — os hits sao do hook homonimo vivo src/hooks/ui/useKeyboardNavigation.ts (usado em src/pages/Index.tsx: |
| 113 | `src/components/dashboard/metrics/types.ts` | D | — | grep -rn 'metrics/types' src → 0; os tipos só são importados por './types' dentro do próprio diretório: AnimatedMetricCard.tsx:4, TrendIndicator.tsx:5, MetricComparison.tsx:3, e reexportados por metrics/index.ts:8 e Metr |
| 114 | `src/components/performance/metricThresholds.ts` | D | `src/components/performance/PerformanceMonitor.tsx (viva: src/pages/lazyViews.ts:45 -> src/pages/ViewRouter.tsx:83 'performance')` | `grep -rn 'metricThresholds' src --include=*.ts --include=*.tsx \| grep -v __tests__` -> 0 linhas fora do proprio arquivo. Unico consumidor e teste: `src/lib/__tests__/scenario-simulation.test.ts:11` (1.000 triplas aleato |
| 115 | `src/hooks/analytics/usePerformance.ts` | D | `src/hooks/performance/useTimingHooks.ts (este sim alcancavel, importado direto por TalkXSuppression.tsx:7 e useTalkMeQueue.ts:3)` | Nao tem implementacao propria - `cat src/hooks/analytics/usePerformance.ts` sao 4 linhas de `export { ... } from`. Consumidores: `src/hooks/analytics/index.ts:8` (barrel tambem orfao: `grep -rn "from '@/hooks/analytics'" |
| 116 | `src/lib/aiJobs/status.ts` | D | `src/hooks/admin/useFilaIa.ts + src/pages/admin-telemetria/AiJobsPanel.tsx são a UI viva dos mesmos estados, mas por outro caminho (RPC ai_jobs_health, confirmada no banco oficial: SELECT em pg_proc devolve ai_jobs_health) e com vocabulário próprio em pt-BR (TotaisFilaIa: naFila/rodando/parcial/concluidas/falhas/canceladas/semDesfecho, useFilaIa.ts:26-37) — não importa AI_JOB_STATUS_LABELS` | grep -rn 'aiJobs/status' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 1 hit, a auto-referência no comentário (:12). MAS o consumidor real existe FORA de src/ (por isso o scanner, que parte de src/main.tsx, nã |
| 117 | `src/lib/calls/MediaTransport.ts` | D | — | grep -rn 'MediaTransport' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 6 hits, TODOS dentro do próprio arquivo (:5 comentário, :50, :62, :67, :92, :98 declarações) + 1 menção em comentário de WhatsAppCallEngi |
| 118 | `src/lib/calls/WhatsAppCallEngine.ts` | D | `src/lib/calls/WhatsAppCallAdapter.ts e src/lib/calls/adapters/CallAdapter.ts são o caminho vivo hoje (12 métodos moldados em tipos do sip.js, sem dial) — não é duplicata: o arquivo explica a diferença em :17-24` | grep -rn 'WhatsAppCallEngine' src --include=*.ts --include=*.tsx \| grep -v __tests__ → 5 hits, TODOS declarações no próprio arquivo (:43, :49, :56, :87) + 1 menção em comentário de MediaTransport.ts:8; 13 hits em __tests |
| 119 | `src/services/crm/singu-adapter.mock.ts` | D | — | O próprio cabeçalho declara 'MÓDULO SÓ-DEV/TESTE' (linhas 1-11) e os dados são sintéticos ('exemplo.invalid', 'Empresa Exemplo Ltda'). Única referência fora de teste: src/services/crm/singu-adapter.ts:152 `await import(' |
| 120 | `src/test/fakeBroadcastChannel.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 121 | `src/test/fakeIndexedDb.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 122 | `src/test/global-setup-tz.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 123 | `src/test/mocks/auditLogsServer.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 124 | `src/test/mocks/auth.tsx` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 125 | `src/test/mocks/queryClient.tsx` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 126 | `src/test/mocks/scheduledMessagesServer.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 127 | `src/test/mocks/supabase.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 128 | `src/test/mocks/tarefas.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 129 | `src/vendor/promo-tarefas/test/cssDoHospedeiro.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 130 | `src/vendor/promo-tarefas/test/mocks/supabase.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |
| 131 | `src/vendor/promo-tarefas/test/mocks/tarefas.ts` | D | — | infra de teste (mock/fake/setup): usado pelos testes, nunca pelo app |

---

## 8. NAO VERIFICADO

| O que | Por que |
|---|---|
| Origem real (commit/PR que criou) de qualquer arquivo anterior a 25/11/2026 | historico reescrito: commit d2e992a923 (25/11/2026) adicionou 14.859 arquivos de uma vez, entao `git log --diff-filter=A` nao da a origem real de nada anterior — provenance por git = NAO VERIFICADO |
| "Deploy no ar" das features ligadas | o Vercel esta bloqueado na propria `main` (secao 3.2); merge no GitHub acontece, chegada em producao nao |
| Comportamento em producao das telas ligadas (request/log real) | mesma causa: sem deploy, nao ha request real a observar |
| Se os 24 barris `index.ts` tem consumidor fora de `src/` | a medicao cobre `src/`; nao varri `e2e/`, `scripts/` nem `supabase/` atras de import desses barris |
| Grafo `graphify-out/graph.json` | gerado em 29/11/2026, divergente do HEAD; nao foi usado como fonte |
| Branch `contexto` | snapshot de 29/11/2026, defasado em relacao ao HEAD de 14/12; nao foi usada |

## 9. Limites desta auditoria, ditos de frente

- **Nao apaguei nada.** B, C e D entram so no relatorio. Apagar 54 arquivos mortos e uma PR a parte, com leitura arquivo a arquivo.
- **A auditoria C-16 do proprio repo** (`docs/pendencias/ca-digo-morto-de-ui-c16.md`, reconferida em 08/12/2026) ja justificava boa parte destas sobras arquivo a arquivo. Encontrei **um erro nela**: ela trata `src/hooks/tasks/useMyTasks.ts` como vivo, mas o arquivo so re-exporta `useMyWorkItems`, esta marcado `@deprecated`, e as duas mencoes em `useMyWorkItems.ts:566,569` sao comentario. Nao corrigi o documento: esta fora do escopo pedido.
- **5 itens em PR aberta de outro agente** nao foram tocados, conforme a regra do AGENTS.md.