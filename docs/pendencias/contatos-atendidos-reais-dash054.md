# DASH-054 — Contatos atendidos reais

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3484
  - A meta "Contatos Atendidos" (painel `useGoalsDashboard` e aviso `useGoalNotifications`, regra única em `src/hooks/analytics/goalCounts.ts`) passou a contar conversas respondidas no período (`answeredTodayCount` da RPC `dashboard_kpi`, o mesmo número do KPI do Dashboard), não contatos criados no período. Cliente antigo que volta conta.
  - Limites da RPC já existente (sem DDL): atribui pelo `assigned_to` ATUAL do contato (não por quem respondeu) e conta conversas, não contatos distintos; conversa iniciada ontem e respondida hoje não conta hoje. Mudar isso exige RPC nova e a definição canônica do DASH-006.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Contatos atendidos reais.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Atendimento no período
- **Existe hoje** (evidência da auditoria): Conta contacts.created_at atribuídos (useGoalsDashboard.ts:118-119)
- **Falta**: Evidência de atendimento
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Retomar cliente antigo não conta

## Dependências

Nenhuma registrada.

## Critério de aceite

- Atendimento no período
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).