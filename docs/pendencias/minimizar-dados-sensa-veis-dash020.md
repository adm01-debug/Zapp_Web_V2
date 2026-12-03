# DASH-020 — Minimizar dados sensíveis

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497 (parcial no transporte)
  - Feito: `useAIStats` monta o alerta só com `contact_name`, `sentiment_score` e `consecutive_low` (sem spread do `details`); telefone, agente, mensagem e ids do alerta não entram mais no estado do app. Teste em `useAIStats.test.tsx`.
  - Fora: como o hook passou a usar a RPC `dashboard_sentiment_alerts` (DASH-073), a projeção no servidor exige migration nessa RPC (ela ainda devolve o `details` inteiro, também para `useSentimentData`) — decisão do dono.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Minimizar dados sensíveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Metade que falta: a RPC ainda devolve o `details` inteiro (02/12/2026)

O front está entregue e ligado: `src/hooks/analytics/useAIStats.ts:185-196` monta o alerta só
com `contact_name`, `sentiment_score` e `consecutive_low` (sem spread de `details`); o hook é
consumido por `AIStatsWidget.tsx:66` e `AIQuickAccess.tsx:90`, com teste em
`useAIStats.test.tsx:515-544`.

Mas a camada declarada do item é **banco** e o critério é "só campos necessários". Em produção
(`tnnnlkbymytvtqngbbqh`), `pg_get_functiondef(dashboard_sentiment_alerts)` é:

```sql
SELECT a.id, a.entity_id, a.created_at, a.details FROM public.audit_logs a ...
```

A RPC continua devolvendo o **`details` jsonb inteiro** (telefone, agente, trecho da mensagem,
ids) para o navegador do supervisor. O front joga fora o que não usa, mas o dado sai do banco e
atravessa a rede. `useSentimentData` consome a mesma RPC.

**Falta**: migration que projete só os 3 campos do `details` dentro da própria RPC. É DDL em
produção, então segue o fluxo de `docs/agentes/banco.md` (arquivo → PR → merge → deploy do
código → apply) e **precisa do dono**.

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