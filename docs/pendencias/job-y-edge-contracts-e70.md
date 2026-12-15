# E70 — Job "🦕 Edge contracts"

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Job "🦕 Edge contracts".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Separar Deno/Go do lint
- **Existe hoje** (evidência da auditoria): Deno/Go dentro de lint-and-typecheck (ci.yml:71-103)
- **Falta**: Criar job
- **Conferido em 13/12/2026 (`main`)**: o job existe e é obrigatório — `.github/workflows/ci.yml:267` define `edge-contracts` (`deno test` só em `supabase/functions`), e `ci.yml:475` o lista em `needs` do `ci-gate`, com o resultado conferido em `ci.yml:483`. Histórico: commit `532aa09bae6d` ("feat: E70 — job Edge contracts separado do node-scripts", #2297). O run `49154238525` (main, 13/12) mostra `✅ Edge contracts` concluído com sucesso: o job roda de verdade a cada PR.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Lint lento; base para E100

## Dependências

Nenhuma registrada.

## Critério de aceite

- Separar Deno/Go do lint
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Conferido em 13/12/2026 (`main`)**: o job existe e é obrigatório — `.github/workflows/ci.yml:267` define `edge-contracts` (`deno test` só em `supabase/functions`), e `ci.yml:475` o lista em `needs` do `ci-gate`, com o resultado conferido em `ci.yml:483`. Histórico: commit `532aa09bae6d` ("feat: E70 — job Edge contracts separado do node-scripts", #2297). O run `49154238525` (main, 13/12) mostra `✅ Edge contracts` concluído com sucesso: o job roda de verdade a cada PR.
