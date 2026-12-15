# 016 — Cobertura com ratchet por pasta/arquivo

- **Estado**: ENTREGUE
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Cobertura com ratchet por pasta/arquivo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Baseline + aperto semanal
- **Existe hoje** (evidência da auditoria): vitest.config.ts:13-42 pisos fixos em src/lib/src/services; perFile explicitamente não ligado (comentário linha 42)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: o ratchet por pasta/arquivo de que o item trata já existe e nunca foi perdido: `vitest.config.ts:44-61` define pisos por arquivo/pasta (ContactForm, mapbox, catalog) — entregue pela PR #1911. O que sobra no texto é outro assunto (cobertura global), não "ratchet por pasta/arquivo".
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.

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

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: o ratchet por pasta/arquivo de que o item trata já existe e nunca foi perdido: `vitest.config.ts:44-61` define pisos por arquivo/pasta (ContactForm, mapbox, catalog) — entregue pela PR #1911. O que sobra no texto é outro assunto (cobertura global), não "ratchet por pasta/arquivo".
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
