# FASE1 — Metas: delta "Progresso Geral", sparklines, kebab "Ações"

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.6 Redesign Dashboard Abas (7 fases)

## Descrição e origem

Metas: delta "Progresso Geral", sparklines, kebab "Ações".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.6 Redesign Dashboard Abas (7 fases)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: KPIs com delta e barras
- **Existe hoje** (evidência da auditoria): delta={null}, bars={null} (src/components/dashboard/GoalsDashboard.tsx:54-55)
- **Falta**: Snapshot de período anterior; menu de ações
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Metas sem tendência

## Dependências

Série histórica

## Critério de aceite

- KPIs com delta e barras
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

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
