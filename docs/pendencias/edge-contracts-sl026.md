# SL-026 — Edge contracts

- **Estado**: NÃO VERIFICÁVEL
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)

## Descrição e origem

Edge contracts.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO VERIFICÁVEL.
- **Planejado**: E70/E100
- **Existe hoje** (evidência da auditoria): —
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- E70/E100
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

**Entregue.** O job existe de verdade em `.github/workflows/ci.yml:267` e o `CI Gate` depende dele (`:475`):

- `deno check` de `supabase/functions/*/index.ts` (contrato de tipos de todas as edges) e `deno test` dos 263
  arquivos `*.test.ts` do diretorio `supabase/functions`.
- Rodado localmente com `deno 2.9.5` (o mesmo do job): **3044 passed, 0 failed, 3 ignored** apos o fix do limiter
  local do `voice-changer` (PR #3974) e `deno check` exit 0.
- O `it.fails`/flakiness que aparecia antes era interferencia de `rateLimitMap` entre casos do mesmo arquivo,
  nao contrato quebrado.
