# Regras de Negócio — Análise de PRs (2026-10-29)

## Critérios de merge automático

Uma PR é mergeada automaticamente se atender TODOS os critérios:

1. **Não é draft** (`draft: false`)
2. **`mergeable_state: "clean"`** (não behind, não dirty, não blocked)
3. **CI Gate verde** (6 required checks: Lint & TypeCheck, Unit Tests, Build, Security Audit, Contrato DB offline, E2E Tests)
4. **Não toca `.github/workflows/`** (esses requerem DECISAO_HUMANA)
5. **Não envolve DDL destrutivo** em produção (REVOKE, DROP, rename de contrato)
6. **Não é SINGU** (bancos `uqysyzndkfiwfztbqvsl`, `vpkmqeumtxhrwgawxdrl` são read-only)

## Critérios de veredito

| Veredito | Condição |
|---|---|
| `DRAFT_SKIP` | `draft: true` |
| `JA_MERGEADA` | `state: "closed"` + `merged: true` |
| `NAO_EXISTE` | PR não encontrada (número inválido) |
| `DECISAO_HUMANA` | Toca `.github/workflows/`, DDL destrutivo, migrations em produção, mudança de arquitetura, feature flag experimental |
| `BLOQUEADO_CONFLITO` | `mergeable_state: "dirty"` (conflito de merge) |
| `BLOQUEADO_BEHIND` | `mergeable_state: "behind"` (branch atrás da main; com `strict=true` bloqueia merge) |
| `BLOQUEADO_CI` | `mergeable_state: "blocked"` com CI Gate vermelho |
| `AGUARDANDO_CI` | Branch atualizada, CI rodando, aguardar resultado |
| `COMPLETAR` | PR válida mas com problema identificado que impede o merge direto |

## Bloqueio sistêmico (HISTÓRICO)

**Período:** main@`2d97c44` (2026-10-24) até 2026-10-27  
**Causa:** 136 arquivos de teste falhando no Unit Tests CI  
**Resolução:** PR #2248 (2026-10-27) reduziu para 1 arquivo; PR #2350 (2026-10-29) eliminou o último

**Impacto:** Todas as 130 PRs não-draft abertas no período 2026-10-26 foram marcadas BLOQUEADO_CI ou BLOQUEADO_CI_E_BEHIND por causa do gate sistêmico, não por problemas próprios.

## Regras de migração (banco)

- DDL em produção: arquivo em `supabase/migrations/` → PR → merge em `main` → `db-migrate.yml`
- `supabase_apply_migration` está com bug — usar `db_query` + INSERT manual no ledger
- Migrations destrutivas (REVOKE, DROP, rename) requerem DECISAO_HUMANA (regra 8 do fluxo Git)

## Branches com auto-merge

PRs com `auto_merge: null` não são atualizadas automaticamente pelo `auto-update-pr-branch.yml`. Precisam de atualização manual via `github_update_pr_branch`.

## Banco oficial

- Projeto: `tnnnlkbymytvtqngbbqh` (Supabase Cloud)
- Bancos SINGU (read-only): `uqysyzndkfiwfztbqvsl`, `vpkmqeumtxhrwgawxdrl`
