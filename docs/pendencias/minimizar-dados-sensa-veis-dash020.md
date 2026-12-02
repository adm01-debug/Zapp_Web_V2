# DASH-020 — Minimizar dados sensíveis

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497 (parcial no transporte)
  - Feito: `useAIStats` monta o alerta só com `contact_name`, `sentiment_score` e `consecutive_low` (sem spread do `details`); telefone, agente, mensagem e ids do alerta não entram mais no estado do app. Teste em `useAIStats.test.tsx`.
  - Fora: como o hook passou a usar a RPC `dashboard_sentiment_alerts` (DASH-073), a projeção no servidor exige migration nessa RPC (ela ainda devolve o `details` inteiro, também para `useSentimentData`) — decisão do dono.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Minimizar dados sensíveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Só campos necessários
- **Existe hoje** (evidência da auditoria): useAIStats faz select('') em audit_logs (useAIStats.ts:143)
- **Falta**: Projeção mínima/RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Supervisor recebe detalhes de auditoria além do necessário

## Dependências

Nenhuma registrada.

## Critério de aceite

- Só campos necessários
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).