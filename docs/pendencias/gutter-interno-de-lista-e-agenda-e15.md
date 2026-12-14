# E15 — Gutter interno de Lista e Agenda

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3517 (campo antigo DIVERGENTE removido)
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
- **Falta**: nada — padding aplicado na raiz de `TasksModule`
- **Verificação byte-a-byte**: conferido em 13/12/2026 — o próprio card já traz a entrega com prova (`TasksModule.gutter.test.tsx`, falha sem o fix). Resíduo: `getComputedStyle` confirma o gutter; a conferência visual em navegador (1280/1440 e 375px) segue NÃO VERIFICADA.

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