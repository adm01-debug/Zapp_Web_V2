# E100 — "Edge contracts" obrigatório

- **Estado**: BLOQUEADO
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

"Edge contracts" obrigatório.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: 7º required check
- **Existe hoje** (evidência da auditoria): depende de E70 inexistente
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 13/12/2026 (E70 entregue; required ainda não)

- **E70 ENTREGUE**: o job `edge-contracts` existe e roda de verdade em
  `.github/workflows/ci.yml:267` (`deno check` de `supabase/functions/*/index.ts`
  + `deno test` de todo `supabase/functions/**/*.test.ts`), e o `CI Gate`
  depende dele (`.github/workflows/ci.yml:475` `needs: [..., edge-contracts, ...]`).
- **E100 (required check) ainda NÃO**: não basta o job existir — ele precisa
  ficar verde. Até 13/12/2026 ele reprovava sempre os mesmos 3 casos do
  `voice-changer` por acúmulo do limiter local entre casos do mesmo arquivo
  (ver PR #3974, que zera o mapa em `withEnv`).
- **Medido depois do fix** (worktree `ecfix`, `deno test` dos 263 arquivos edge):
  **3044 passed, 0 failed, 3 ignored**; `deno check` exit 0. Antes: 3041 passed,
  3 failed (`R1 ponto 2`, `R1 ponto 2 (ausente)`, `kill switch: LIGADA`).
- **Falta para fechar E100**: 7 dias corridos do job verde na `main` e então
  entrar em `required_status_checks` (mudança em branch protection → regra 8,
  só com o dono).

## Camadas afetadas

functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

E70

## Critério de aceite

- 7º required check
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).