# E15 — Gutter interno de Lista e Agenda

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3517
  - `src/components/tasks/TasksModule.tsx`: a raiz `tasks-module` aplica o gutter (px-4/pt-2 no celular, `--layout-gutter` a partir de md) e o contêiner rolável dos modos ganhou `pb-4`/`md:pb-[var(--layout-gutter)]`. Cobre cabeçalho, KPIs, toolbar, Lista, Agenda e Quadro (o ViewContainer não envolve views `layout:'full'`).
  - Prova: `src/components/tasks/__tests__/TasksModule.gutter.test.tsx` (falha sem o fix). A linha citada na auditoria (:235) estava defasada; o certo era :321.
  - Fora: conferência visual em navegador (largura do Quadro em 1280/1440 e carrossel em 375px) — NÃO VERIFICADO.
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.2 Fusão Quadro→Tarefas (50)

## Descrição e origem

Gutter interno de Lista e Agenda.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.2 Fusão Quadro→Tarefas (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Com tasks em layout:'full', Lista e Agenda recebem o padding por dentro
- **Existe hoje** (evidência da auditoria): tasks virou layout:'full' (src/services/navigation.service.ts:63); ViewContainer não aplica wrapper (src/components/layout/ViewContainer.tsx:33); a raiz do módulo não tem padding (src/components/tasks/TasksModule.tsx:235); nenhum layout-gutter em TasksListMode/TasksAgendaMode
- **Falta**: nada — o gutter é aplicado na raiz do módulo de tarefas
- **Verificação byte-a-byte**: conferido em 13/12/2026 contra a `main`. O módulo de tarefas mudou de casa desde a auditoria: hoje vive em `src/vendor/promo-tarefas/components/tasks/` (o caminho `src/components/tasks/` do card não existe mais). A raiz aplica `px-4 pt-2 md:px-[var(--layout-gutter)] md:pt-[var(--layout-gutter)]` (TasksModule.tsx:326) e o contêiner rolável dos modos aplica `pb-4 md:pb-[var(--layout-gutter)]` (TasksModule.tsx:407). Prova automatizada: `TasksModule.gutter.test.tsx:50` ("a raiz aplica o gutter lateral e de topo"). Resíduo: conferência visual em navegador (Quadro em 1280/1440 e carrossel em 375px) segue NÃO VERIFICADA.

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Tela de Tarefas encostada nas bordas: regressão visual

## Dependências

Nenhuma registrada.

## Critério de aceite

- Com tasks em layout:'full', Lista e Agenda recebem o padding por dentro
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Falta**: Padding/scroll nas raízes de Lista, Agenda, cabeçalho e KPIs
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3517
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo automatico do ledger contra a `main`: a PR citada no estado (#3517) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.
<!-- origem 3963 --> - **Falta**: Padding/scroll nas raízes de Lista, Agenda, cabeçalho e KPIs
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
