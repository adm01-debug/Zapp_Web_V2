# 120 — Edge contracts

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

## Conferência de 13/12/2026 (job existe e roda; estava vermelho)

- **Existe hoje**: job `edge-contracts` em `.github/workflows/ci.yml:267` roda
  `deno check --config scripts/ci/deno.json --frozen supabase/functions/*/index.ts`
  + `deno test` de todos os `supabase/functions/**/*.test.ts` (263 arquivos hoje),
  e é dependência do `CI Gate` (`:475`).
- **Achado real**: o job estava vermelho — 3 casos do `voice-changer` reprovavam
  por acúmulo do limiter local (16 chamadas / mesmo `USER_ID` / teto 10-60s).
  Corrigido na PR #3974 (`resetRateLimitMap()` em `withEnv`).
- **Medido depois do fix**: 3044 passed, 0 failed, 3 ignored; `deno check` exit 0.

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