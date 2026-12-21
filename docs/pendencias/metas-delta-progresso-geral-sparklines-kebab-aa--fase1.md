# FASE1 — Metas: delta "Progresso Geral", sparklines, kebab "Ações"

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.6 Redesign Dashboard Abas (7 fases)

## Descrição e origem

Metas: delta "Progresso Geral", sparklines, kebab "Ações".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.6 Redesign Dashboard Abas (7 fases)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL com `delta={null}, bars={null}`.
- **Falta reportada**: snapshot de período anterior; menu de ações.

## Reverificação 12/12/2026 — entregue

- **Mini-barras**: `GoalsDashboard.tsx` calcula `riskBars/progressBars/doneBars` com o % real de cada meta (sem série inventada).
- **(1) Snapshot de período anterior** — `previousPeriodRange()` em `useGoalsDashboard.ts` devolve a janela imediatamente anterior do mesmo tamanho (ontem / semana passada / mês passado). A query `goals-previous` refaz as três contagens (mensagens enviadas, atendidos via `dashboard_kpi`, encerramentos via `conversation_closures`) nessa janela e `overallDelta` compara o progresso geral atual com o anterior **nos alvos atuais**, para medir evolução do trabalho e não mudança de régua. Período anterior zerado devolve `null` (a tela não mostra variação inventada).
- **(2) Menu de ações (kebab)** — botão "Ações das metas" com: Configurar metas (abre o `GoalsConfigDialog`, que já contém o histórico), Exportar em CSV (arquivo `metas-<período>-<data>.csv` gerado a partir dos números da tela) e Copiar resumo (texto com período, realizado/alvo e situação).
- **Testes**: `useGoalsDashboard.test.tsx` cobre delta +100% com período anterior pela metade e o caso sem base; `GoalsDashboard.test.tsx` cobre exportação (Blob `text/csv` + download) e cópia do resumo.

## Camadas afetadas

UI + hook de analytics (leitura)

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md`. Alvos vigentes vêm de `getGoalTarget` (DASH-056); alvo 0 fica fora da média (DASH-055).

## Critério de aceite

- KPIs com delta e barras — atendido.
- Integração de ponta a ponta (banco → hook → UI), sem regressão e sem perder dado.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
<!-- origem 3963 --> - **Planejado**: KPIs com delta e barras
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): delta={null}, bars={null} (src/components/dashboard/GoalsDashboard.tsx:54-55)
<!-- origem 3963 --> - **Falta**: Snapshot de período anterior; menu de ações
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> UI
<!-- origem 3963 --> Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
<!-- origem 3963 --> ## Raio de impacto
<!-- origem 3963 --> Metas sem tendência
<!-- origem 3963 --> ## Dependências
<!-- origem 3963 --> Série histórica
<!-- origem 3963 --> - KPIs com delta e barras
<!-- origem 3963 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega (FASE1)

Delta real e menu de acoes entregues; as barras ja existiam.

### Delta do "Progresso Geral"

- `src/hooks/analytics/useGoalsDashboard.ts`: `rotuloPeriodoAnterior()` (Hoje -> ontem,
  Semana -> semana anterior, Mes -> mes anterior), `progressoDoRecorte()` (mesma regra do
  progresso atual: teto de 100% por meta, alvo > 0, `hasData !== false`, meta sem dado fora
  da media) e `periodoAnterior` calculado por `goalPeriodRange(periodo, dateRange.from - 1)`.
- Query `goals-periodo-anterior` le as tres fontes do recorte anterior (mensagens do agente,
  atendidos e encerramentos) e devolve `progressoAnterior`; `null` quando o recorte anterior
  nao tem dado (nunca `0%` nem `+100%`).
- `src/components/dashboard/GoalsDashboard.tsx`: `delta={null}` -> `delta` com `pct` e
  `label` "vs. ontem/semana/mes anterior" em pill, consumido por
  `DashboardKpiCard.tsx:189-222` (`DeltaLine`). O card principal continua em skeleton apenas
  pela leitura do recorte atual: a query comparativa nao entra em `isLoading`.

### Menu de acoes (kebab)

- `src/components/dashboard/goals/GoalsTable.tsx`: o botao unico que so abria "Configurar"
  virou kebab `DropdownMenu` com **Configurar meta**, **Ver so concluidas**, **Ver so ativas**
  e **Atualizar progresso** (novo `onRefresh` opcional, ligado a `atualizar()` do hook, que
  invalida as queries `goals-`).

### Verificacao

- `src/hooks/analytics/__tests__/useGoalsDashboard.test.tsx`: 7 casos novos (rotulo por
  periodo, recorte vazio -> `null`, alvo 0 e meta sem dado fora da media, teto de 100% por
  meta, primeira leitura sem comparacao, delta com sinal, `atualizar()` refaz a leitura).
  55 verdes + 1 todo.
- Prova por `git stash` do hook: sem a implementacao os casos novos falham
  (`rotuloPeriodoAnterior is not a function`, `progressoDoRecorte is not a function`).
- `tsc -b --force` limpo; `eslint` sem saida nos 4 arquivos.
- Herdado, nao deste item: `GoalsDashboard.test.tsx` falha 2 casos de troca de periodo por
  relogio da maquina (`main` falha 4 no mesmo arquivo).

### Uniao sem perda (18/12/2026)

- A implementacao acima (`rotuloPeriodoAnterior`, `progressoDoRecorte`, `atualizar`) foi
  incorporada ao hook da `main`, que ja trazia a variante AA (`previousPeriodRange` +
  `overallDelta`). As duas calculam o progresso anterior com a mesma regra; a tela usa o
  `progressoAnterior` (FASE1) para o rotulo "vs ontem/semana/mes anterior" e cai no
  `overallDelta` (AA) quando so ele tem base de comparacao.
