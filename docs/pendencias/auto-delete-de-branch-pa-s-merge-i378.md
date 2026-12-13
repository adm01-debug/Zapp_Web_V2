# I-378 — Auto-delete de branch pós-merge

- **Estado**: ✅ ENTREGUE (conferido ao vivo na API em 13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.11 Issues abertas do GitHub (15)

## Descrição e origem

Auto-delete de branch pós-merge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.11 Issues abertas do GitHub (15)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: issue 13/09
- **Existe hoje** (evidência da auditoria): delete_branch_on_merge: true no baseline (scripts/ci/github-settings-baseline.json:26) + workflow branch-hygiene-audit.yml
- **Falta**: nada no código — issue #378 fechada.
- **Verificado em 13/12/2026**: `gh api repos/adm01-debug/Zapp_Web_V2` devolve
  `delete_branch_on_merge=true` e `allow_auto_merge=true`; o baseline
  `scripts/ci/github-settings-baseline.json` declara o mesmo e é conferido pelo
  `github-settings-guard.mjs`; a higiene roda em `.github/workflows/branch-hygiene-audit.yml`.
  A issue #378 foi fechada.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- issue 13/09
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).