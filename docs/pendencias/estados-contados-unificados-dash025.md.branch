# DASH-025 — Estados contados unificados
- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes
## Descrição e origem
Estados contados unificados.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: myActive só ativos
- **Existe hoje** (evidência da auditoria): myActive sem filtro de status (…:88)
- **Falta**: Predicados explícitos — reverificado 10/12/2026: a regressão é real e está viva em produção hoje (`dashboard_contact_counts.myActive` voltou a usar `NOT IN ('resolved','archived')` em vez de `= 'open'`, reintroduzida sem querer pela migration `20261206235500_dash013_dash051_contagens_convivem.sql`, que partiu da versão DASH-024). **Já coberto por PR aberta**: #3774 (`supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql` + guard `scripts/ci/dashboard-contact-counts-myactive.unit.mjs`), deixada aberta propositalmente — contém DDL de produção, aguarda aprovação do dono.
- **Conferido em 13/12/2026 (produção)**: a versão vigente de `public.dashboard_contact_counts` em `tnnnlkbymytvtqngbbqh` usa `conversation_status = 'open'` em `myActive`; a migration `20261209040000` consta como aplicada em `supabase_migrations.schema_migrations` e o guard `scripts/ci/dashboard-contact-counts-myactive.unit.mjs` (presente na `main`) passa `2/2` sobre o corpo vigente. A PR #3774 (#3857) que carregava o conserto está MERGED. Com o RPC, rodado sob claims de staff, `myActive` passou de 31 (predicado regredido) para 29: exatamente 2 conversas `assigned_to`/dono com status `resolved` deixaram de contar. Efeito prático: "Minhas ativas" só conta aberta.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
"Minhas ativas" conta resolvidas
## Dependências
Nenhuma registrada.
## Critério de aceite
- myActive só ativos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Verifica??o ? 14/12/2026
Resolvido pela PR #3774, j? mergeada:
- `gh pr view 3774` ? `MERGED` em `2026-12-10T09:53:44Z`.
- `supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql` est? em `origin/main` (confirmado por `git ls-tree -r origin/main`).
- Guard citado no card (`scripts/ci/`) acompanha a migration na mesma PR.
<!-- origem 3942 --> - **Estado**: PARCIAL
- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3970 --> - **Em andamento**: PR #3884 (trata deste item; conferir o estado antes de refazer)
<!-- origem 3982 --> - **Estado**: ✅ IMPLEMENTADO (14/12/2026)
<!-- origem 3982 --> ## Verifica??o ? 14/12/2026
<!-- origem 3982 --> Resolvido pela PR #3774, j? mergeada:
<!-- origem 3982 --> - `gh pr view 3774` ? `MERGED` em `2026-12-10T09:53:44Z`.
<!-- origem 3982 --> - `supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql` est? em `origin/main` (confirmado por `git ls-tree -r origin/main`).
<!-- origem 3982 --> - Guard citado no card (`scripts/ci/`) acompanha a migration na mesma PR.
<main perdedor> - **Estado**: IMPLEMENTADO
<main perdedor> - **Falta**: nada.
<main perdedor> - **Reverificado (12/12/2026) — correção mergeada e viva**: a regressão de 10/12/2026 foi corrigida pela PR **#3774** (merge `0a3b2a7`, branch `claude/fix-dash025-myactive-open-261209-1230`), que criou `supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql`. Conferido em produção via `pg_proc.prosrc`: o `myActive` de `public.dashboard_contact_counts` hoje é `assigned_to = public.get_profile_id_for_user(auth.uid()) AND conversation_status = 'open'` — só conversa aberta. A proteção contra reintrodução existe na `main` em `scripts/ci/dashboard-contact-counts-myactive.unit.mjs` (falha se a última migration que redefine a função não mantiver `= 'open'`).
<main perdedor> - **Verificação byte-a-byte**: última migration que define a função é `20261209040000`; o corpo em produção bate com ela (DASH-013 `pending` pela CTE `fila`, DASH-051 denominador do `slaRate`, trava E33, `deleted_at IS NULL` preservados).
<main perdedor> ## Aplicado em produção (12/12/2026)
<main perdedor> `20261209040000_dash025_myactive_open_restaurar.sql` estava mergeada na `main` e **não aplicada** em
<main perdedor> `tnnnlkbymytvtqngbbqh` (drift: produção parava em `20261209160000`). Aplicada via MCP e registrada em
<main perdedor> `supabase_migrations.schema_migrations`. Verificado no `pg_get_functiondef` de
<main perdedor> `public.dashboard_contact_counts`: `myActive` voltou a exigir `conversation_status = 'open'`.
## Aplicado em produção (12/12/2026)
`20261209040000_dash025_myactive_open_restaurar.sql` estava mergeada na `main` e **não aplicada** em
`tnnnlkbymytvtqngbbqh` (drift: produção parava em `20261209160000`). Aplicada via MCP e registrada em
`supabase_migrations.schema_migrations`. Verificado no `pg_get_functiondef` de
`public.dashboard_contact_counts`: `myActive` voltou a exigir `conversation_status = 'open'`.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 4013 --> - **Estado**: IMPLEMENTADO
<!-- origem 4013 --> - **Falta**: nada.
<!-- origem 4013 --> - **Reverificado (12/12/2026) — correção mergeada e viva**: a regressão de 10/12/2026 foi corrigida pela PR **#3774** (merge `0a3b2a7`, branch `claude/fix-dash025-myactive-open-261209-1230`), que criou `supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql`. Conferido em produção via `pg_proc.prosrc`: o `myActive` de `public.dashboard_contact_counts` hoje é `assigned_to = public.get_profile_id_for_user(auth.uid()) AND conversation_status = 'open'` — só conversa aberta. A proteção contra reintrodução existe na `main` em `scripts/ci/dashboard-contact-counts-myactive.unit.mjs` (falha se a última migration que redefine a função não mantiver `= 'open'`).
<!-- origem 4013 --> - **Verificação byte-a-byte**: última migration que define a função é `20261209040000`; o corpo em produção bate com ela (DASH-013 `pending` pela CTE `fila`, DASH-051 denominador do `slaRate`, trava E33, `deleted_at IS NULL` preservados).
