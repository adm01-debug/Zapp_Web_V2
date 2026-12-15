# E47 — Web Vitals reais

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Web Vitals reais.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Speed Insights
- **Existe hoje** (evidência da auditoria): src/lib/web-vitals iniciado em src/main.tsx:7; sem Speed Insights
- **Falta**: ~~Habilitar~~ ? entregue (ver "Reconcilia??o")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Vercel

## Critério de aceite

- Speed Insights
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reconcilia??o (13/12/2026)

O card dizia "src/lib/web-vitals iniciado em src/main.tsx:7; sem Speed Insights".
Hoje o Speed Insights esta ligado e provado:

- `src/main.tsx:41` ? `void import("./lib/speed-insights").then((m) => m.initSpeedInsights())`.
- `src/lib/speed-insights.ts` ? injeta `@vercel/speed-insights` em tempo ocioso (`requestIdleCallback`), fora do bundle inicial de proposito (o comentario do modulo registra que inline custava +0,8 KB e a folga do orcamento era 3,2 KB).
- `src/lib/__tests__/web-vitals-coleta.test.ts` ? prova que so existe UM `initSpeedInsights` (em `speed-insights.ts`, nao em `web-vitals.ts`) e que chamar duas vezes nao injeta duas vezes.

O motivo original do item era "o painel estava habilitado mas sem nada instrumentando" ? fechado.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3969 --> - **Estado**: PARCIAL
<!-- origem 3969 --> - **Falta**: Habilitar
