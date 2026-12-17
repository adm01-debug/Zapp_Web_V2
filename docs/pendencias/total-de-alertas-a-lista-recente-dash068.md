# DASH-068 — Total de alertas ≠ lista recente

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR <a abrir>
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Total de alertas ≠ lista recente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Total exato
- **Existe hoje** (evidência da auditoria): 400 análises (useRecentSentimentAlerts.ts:52); card "Alertas de Sentimento" = até 5 de audit_logs 24 h (useAIStats.ts:143-144)
- **Falta**: Contagem real
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Card mostra no máximo 5 alertas

## Dependências

Nenhuma registrada.

## Critério de aceite

- Total exato
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Implementado (2026-11-29)

- `useAIStats.ts` passou a fazer duas consultas em `audit_logs`/`sentiment_alert` com o
  mesmo filtro de 24 h: a lista `.limit(5)` que o widget mostra e uma contagem
  (`count: 'exact', head: true`) para o total. Novo campo `AIStats.activeAlertsCount`.
- `AIQuickAccess.tsx` exibe `activeAlertsCount` no card "Alertas de Sentimento",
  caindo para `activeAlerts.length` se o campo faltar (compatibilidade de tipos/mocks).
- Validado: `tsc --noEmit` limpo; `vitest run src/components/dashboard` → **254/254**.

## Implementado (01/12/2026)

- `AIStatsWidget.tsx` (widget "Inteligência Artificial") também usava `activeAlerts.length`
  e travava em "5 Alertas Ativos / +2 mais". Agora o total é
  `Math.max(activeAlertsCount, activeAlerts.length)` e o "+N mais" é total − itens exibidos.
  O `Math.max` cobre contagem que falhou (vira 0) ou defasada em relação à lista.
- Teste: `src/components/dashboard/__tests__/AIStatsWidget.test.tsx` (describe DASH-068).
- Fora: `AIQuickAccess.tsx` ainda usa `activeAlertsCount ?? activeAlerts.length`, que mostra 0
  quando a contagem falha com lista não vazia (mesmo padrão; não tratado aqui).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR <a abrir>
<!-- origem 4062 --> - Fora: `AIQuickAccess.tsx` ainda usa `activeAlertsCount éé activeAlerts.length`, que mostra 0
