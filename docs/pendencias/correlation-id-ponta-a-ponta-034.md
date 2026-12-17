# 034 — Correlation ID ponta a ponta

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Correlation ID ponta a ponta.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: x-request-id do clique ao webhook
- **Existe hoje** (evidência da auditoria): _shared/observability.ts (withRequestId) usado em health/status/metrics; docs/runbooks/slo.md (F91) diz que o id não atravessa os 3 saltos
- **Falta**: Propagar (reverificado 10/12/2026 — programa de trabalho cruzando front/~30 edges/banco, não 1-3 arquivos: ~70 arquivos/~184 ocorrências ainda chamam `supabase.functions.invoke(` direto, sem passar por `invokeEdge` — não enviam header de correlação; `query_telemetry` não tem coluna `request_id`. `invokeEdge` (PE-16) já injeta os headers onde é usado — a lacuna é cobertura, não desenho.)

## Entregue nesta rodada (14/12/2026)

O primeiro salto sem correlação era o de **maior volume** e ficou fechado:

- `supabase/functions/evolution-webhook/index.ts` — `serve(withRequestId("evolution-webhook", …))`: cada evento do provedor ganha `rid` no log estruturado e o eco em `X-Request-ID`; o id resolvido é passado a `handleEvolutionWebhook(req, deps, requestId)` e daí a `handleIncomingMessage`.
- `supabase/functions/_shared/evolution-webhook-messages.ts` — `handleIncomingMessage(…, requestId?)` repassa o id a `triggerChatbotL1IfNeeded`, que envia `x-request-id` no `fetch` da edge `chatbot-l1`. Sem `requestId` nenhum cabeçalho é inventado (nada de correlação falsa).
- Teste: `_shared/__tests__/evolution-webhook-messages.chatbot-l1.test.ts` → `034: o requestId do webhook segue no x-request-id da chamada ao chatbot-l1`, que falha sem o patch (`AssertionError: o mesmo rid da entrada segue na saída`). O eco/geração do `withRequestId` já era coberto por `_shared/observability.test.ts`.

**Ainda falta (escopo separado, ~70 arquivos):** os chamadores de `supabase.functions.invoke(` que não passam por `invokeEdge`, e a coluna `request_id` em `query_telemetry` (DDL — vai por migration em PR própria).

- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Rastrear 1 envio exige garimpo

## Dependências

Nenhuma registrada.

## Critério de aceite

- x-request-id do clique ao webhook
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).