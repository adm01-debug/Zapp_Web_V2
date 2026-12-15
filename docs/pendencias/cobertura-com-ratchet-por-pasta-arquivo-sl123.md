# SL-123 — Cobertura com ratchet por pasta/arquivo

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Cobertura com ratchet por pasta/arquivo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Baseline + aperto semanal
- **Existe hoje** (evidência da auditoria): vitest.config.ts:13-42 pisos fixos em src/lib/src/services; perFile explicitamente não ligado (comentário linha 42)
- **Falta**: ~~Ratchet por escopo~~ — já existe (`vitest.config.ts:44-61`, comentário citando "SL-123" na linha 47, PR #1911). Falta real (reverificado 10/12/2026, item duplicado de 016 — mesmo texto, mesma lacuna): o ratchet nunca é APLICADO no CI (shards de `unit-tests` sem `--coverage`; agregação nunca implementada, `ci.yml:353-355`). Decisão do dono: arquitetura de coverage agregado + se bloqueia merge.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Código sem teste entra sem barreira

## Dependências

Nenhuma registrada.

## Critério de aceite

- Baseline + aperto semanal
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3853 --> - **Estado**: ENTREGUE
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: item duplicado de 016. Pisos por arquivo/pasta em `vitest.config.ts:44-61` (comentário citando SL-123 na linha 47), entregues pela PR #1911.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 4013 --> - **Estado**: ENTREGUE
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Nota**: item duplicado de 016. Pisos por arquivo/pasta em `vitest.config.ts:44-61` (comentário citando SL-123 na linha 47), entregues pela PR #1911.
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
