# 016 — Cobertura com ratchet por pasta/arquivo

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
- **Falta**: ~~Ratchet por escopo~~ — já existe (`vitest.config.ts:44-61`, pisos por arquivo/pasta para ContactForm/mapbox/catalog, PR #1911, 09/10/2026). Falta real (reverificado 10/12/2026): o ratchet nunca é APLICADO no CI — os 3 shards de `unit-tests` em `ci.yml:111` rodam sem `--coverage`; o próprio `ci.yml:353-355` documenta que a agregação entre shards nunca foi implementada. Rodar a suíte inteira sem shard excede o timeout de 20min (testado: não terminou em 9m40s). Decisão do dono: arquitetura de coverage agregado por shard + se isso passa a bloquear merge — risco real de quebrar CI de todo mundo se a medição agregada não bater com os pisos declarados.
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
<!-- origem 3853 --> - **Nota**: o ratchet por pasta/arquivo de que o item trata já existe e nunca foi perdido: `vitest.config.ts:44-61` define pisos por arquivo/pasta (ContactForm, mapbox, catalog) — entregue pela PR #1911. O que sobra no texto é outro assunto (cobertura global), não "ratchet por pasta/arquivo".
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 4013 --> - **Estado**: ENTREGUE
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Nota**: o ratchet por pasta/arquivo de que o item trata já existe e nunca foi perdido: `vitest.config.ts:44-61` define pisos por arquivo/pasta (ContactForm, mapbox, catalog) — entregue pela PR #1911. O que sobra no texto é outro assunto (cobertura global), não "ratchet por pasta/arquivo".
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
