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
- **Falta**: Propagar (reverificado 10/12/2026 — programa de trabalho cruzando front/~30 edges/banco, não 1-3 arquivos: ~70 arquivos/~184 ocorrências ainda chamam `supabase.functions.invoke(` direto, sem passar por `invokeEdge` — não enviam header de correlação; `evolution-webhook/index.ts` tem ZERO ocorrência de correlationId, usa `console.log` cru; `query_telemetry` não tem coluna `request_id`. `invokeEdge` (PE-16) já injeta os headers onde é usado — a lacuna é cobertura, não desenho.)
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