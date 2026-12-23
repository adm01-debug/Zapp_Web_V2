# IA-021 — Sentimento com o mesmo significado em todo lugar

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Sentimento com o mesmo significado em todo lugar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Vocabulário canônico em análise, contato, churn, alerta e CRM
- **Existe hoje** (evidência da auditoria): Normalização em useAIStats.ts:84-95, useRecentSentimentAlerts.ts:35-60; CRMAutoSync manda ao CRM positive/negative/neutral por palavra-chave (src/components/inbox/CRMAutoSync.tsx:29-44) e neutral fixo (:110)
- **Falta**: ~~Sync do CRM usar a análise canônica~~ — código citado pela auditoria (CRMAutoSync.tsx keyword matching + neutral fixo) não existe mais (PR #2156, 21/10) — quem enfileira é o trigger trg_enqueue_crm_sync_from_closure, sem fabricar default. ai_sentiment só é escrito via normalizeSentiment() canônico; sentimentForExternalCrm() traduz pt-BR→EN só na fronteira. Testes: 11/11 passaram.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

CRM recebe sentimento "chutado" por palavra-chave

## Dependências

Nenhuma registrada.

## Critério de aceite

- Vocabulário canônico em análise, contato, churn, alerta e CRM
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
