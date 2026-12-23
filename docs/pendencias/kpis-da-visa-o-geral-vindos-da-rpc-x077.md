# X077 — KPIs da Visão geral vindos da RPC

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)

## Descrição e origem

KPIs da Visão geral vindos da RPC.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: useTalkXOverviewStats
- **Existe hoje** (evidência da auditoria): RPC talkx_overview_stats existe sem consumidor; KPIs calculados no navegador (TalkXOverview.tsx:173-185,219-223)
- **Falta**: Hook + comparativo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Números dependem de baixar todas as campanhas

## Dependências

X072

## Critério de aceite

- useTalkXOverviewStats
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## ✅ Entregue (X176/X077 fechados em 05/12/2026)

O hook existe e está ligado ponta a ponta: `useTalkXOverviewStats` (`src/hooks/integrations/useTalkXOverviewStats.ts:79`,
com `parseOverviewStats`) é chamado em `src/components/talkx/TalkXOverview.tsx:300` com o período e o intervalo
escolhidos na tela, e devolve KPIs + comparativo. A aba de analytics usa `talkx_overview_stats` direto em
`src/components/talkx/TalkXAnalytics.tsx:263` (montada em `TalkXView.tsx:797`), com os cinco KPIs e o comparativo.

Prova: `src/components/talkx/__tests__/TalkXOverview.comparativo.test.tsx` (payload cru da RPC → número na tela) e
`TalkXOverview.filters.test.tsx` (o período escolhido chega ao hook) rodam verdes na suíte do TalkX.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
