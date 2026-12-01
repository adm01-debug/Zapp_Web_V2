# 182 — Testes reais, contratos de provedor, isolamento, concorrência

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3509
  - `tests/contracts/ai-provider-matrix.contract.test.ts` (180 casos, sem rede): os 3 adaptadores × 9 status × 3 corpos (válido, sem `choices`, não-JSON), com e sem prazo, provam repasse fiel + classe de `classifyFailure`; o despacho `generateWithRouting` é provado em sucesso, 200 não-JSON, 200 sem `choices`, 4xx (`request_error`, sem retry), 5xx/408/429 (`error`, 3 tentativas), rede (502) e prazo (504/`TIMEOUT`), com orçamento liberado/liquidado e `fallbackUsed`/`model_substituted` falsos.
  - Fora: fallback com `allow_fallback` e troca de modelo pela allowlist já tinham contrato próprio (`ai-fallback-and-test`, `ai-routing`); "200 sem `choices`" fica fixado como `ok:true` (quem decide é o consumidor) — mudar isso altera todos os consumidores.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Testes reais, contratos de provedor, isolamento, concorrência.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Matriz completa
- **Existe hoje** (evidência da auditoria): Muitos contratos em tests/contracts/ai-.ts
- **Falta**: Completar matriz
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Matriz completa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).