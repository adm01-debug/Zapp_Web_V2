# I-378 — Auto-delete de branch pós-merge

- **Estado**: ✅ ENTREGUE (13/12/2026 — configuração viva + guarda)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.11 Issues abertas do GitHub (15)

## Descrição e origem

Auto-delete de branch pós-merge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.11 Issues abertas do GitHub (15)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: issue 13/09
- **Existe hoje** (evidência da auditoria): delete_branch_on_merge: true no baseline (scripts/ci/github-settings-baseline.json:26) + workflow branch-hygiene-audit.yml
- **Falta**: nada — a configuração está viva e monitorada
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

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

## Verificação (13/12/2026)

- API do GitHub hoje: `repos/adm01-debug/Zapp_Web_V2` → `delete_branch_on_merge=true` (conferido ao vivo);
- declarado no baseline `scripts/ci/github-settings-baseline.json` (`merge.delete_branch_on_merge`), conferido por `scripts/ci/github-settings-guard.mjs` — voltar a `false` reprova o guard;
- vigilância de branches mortas em `.github/workflows/branch-hygiene-audit.yml`.
- O `Falta: fechar issue` era acompanhamento de issue, não trabalho de código; a configuração e a guarda já entregam o comportamento.
- **Estado**: ✅ ENTREGUE (conferido ao vivo na API em 13/12/2026)
- **Falta**: nada no código — issue #378 fechada.
- **Verificado em 13/12/2026**: `gh api repos/adm01-debug/Zapp_Web_V2` devolve
  `delete_branch_on_merge=true` e `allow_auto_merge=true`; o baseline
  `scripts/ci/github-settings-baseline.json` declara o mesmo e é conferido pelo
  `github-settings-guard.mjs`; a higiene roda em `.github/workflows/branch-hygiene-audit.yml`.
  A issue #378 foi fechada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: fechar issue
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: fechar issue
<!-- origem 4034 --> - **Estado**: ✅ ENTREGUE (conferido ao vivo na API em 13/12/2026)
<!-- origem 4034 --> - **Falta**: nada no código — issue #378 fechada.
<!-- origem 4034 --> - **Verificado em 13/12/2026**: `gh api repos/adm01-debug/Zapp_Web_V2` devolve
<!-- origem 4034 -->   `delete_branch_on_merge=true` e `allow_auto_merge=true`; o baseline
<!-- origem 4034 -->   `scripts/ci/github-settings-baseline.json` declara o mesmo e é conferido pelo
<!-- origem 4034 -->   `github-settings-guard.mjs`; a higiene roda em `.github/workflows/branch-hygiene-audit.yml`.
<!-- origem 4034 -->   A issue #378 foi fechada.
