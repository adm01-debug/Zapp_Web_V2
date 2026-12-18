# SL-230 — Web Vitals → edge client-observability

- **Estado**: OBSOLETO
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Web Vitals → edge client-observability.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Coleta real com fonte única
- **Existe hoje** (evidência da auditoria): Speed Insights lazy; coletor próprio manual
- **Falta**: Edge de coleta
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Coleta real com fonte única
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Decisao ? 14/12/2026: sem edge de coleta; a fonte unica ja existe

O card pede "coleta real com fonte unica" e aponta "edge de coleta" como falta. Decidido:
**nao criar edge**.

- A coleta real ja roda: `src/main.tsx:41` importa `src/lib/speed-insights.ts`
  dinamicamente e `initSpeedInsights()` (`:23-40`) injeta o coletor do Speed Insights da
  Vercel em tempo ocioso. E o proprio `speed-insights.ts` documenta que nasceu porque o
  painel estava habilitado **sem instrumentacao** e respondia zero datapoints (E36).
- O coletor proprio `src/lib/web-vitals.ts` (`initWebVitals`, chamado em `main.tsx:9`)
  mede LCP/FID/CLS/INP/TTFB/FCP/TTI e **so escreve em log/buffer local**
  (`onMetric`, `:69-79`): e diagnostico de dev, nao uma segunda fonte de telemetria.
- Criar uma edge de coleta seria exatamente uma **segunda fonte**, contrariando o
  criterio "fonte unica". A Vercel Speed Insights ja agrega por rota/projeto e nao exige
  tabela propria.

Itens 033/231/SL-230 sao o mesmo achado (duplicados); fechados juntos.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
