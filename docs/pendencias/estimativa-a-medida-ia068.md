# IA-068 — Estimativa × medida

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3507
  - Abas Resumo e Sentimento do painel de IA passam a usar o mesmo rótulo "Satisfação estimada (IA)", com a explicação "não é resposta de pesquisa CSAT" (`ESTIMATED_SATISFACTION_LABEL` em `src/components/inbox/ai-tools/analysisConfigs.ts`).
  - Relatório agendado `conversation_analytics` (`supabase/functions/send-scheduled-report`) rotula "Satisfação Estimada (IA) — média" e deixa de contar nota ausente como 3 (sem nota → "N/A"); o valor enviado por e-mail pode mudar.
  - Telas de CSAT respondido (JourneyStatsHero, ContactStatsStrip, SatisfactionMetrics) já estavam certas e não foram tocadas.
  - Abas Resumo e Sentimento do painel de IA passam a usar o mesmo rótulo "Satisfação estimada (IA)", com a explicação "não é resposta de pesquisa CSAT" (`ESTIMATED_SATISFACTION_LABEL` em `src/components/inbox/ai-tools/analysisConfigs.ts`).
  - Relatório agendado `conversation_analytics` (`supabase/functions/send-scheduled-report`) rotula "Satisfação Estimada (IA) — média" e deixa de contar nota ausente como 3 (sem nota → "N/A"); o valor enviado por e-mail pode mudar.
  - Telas de CSAT respondido (JourneyStatsHero, ContactStatsStrip, SatisfactionMetrics) já estavam certas e não foram tocadas.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Estimativa × medida.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSAT respondido separado de estimado
- **Existe hoje** (evidência da auditoria): Zero/ausência preservados (IA-023)
- **Falta**: Rotular estimado em todas as telas
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Satisfação estimada confundida com CSAT real

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSAT respondido separado de estimado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).