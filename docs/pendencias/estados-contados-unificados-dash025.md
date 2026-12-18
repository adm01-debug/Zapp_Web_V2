# DASH-025 — Estados contados unificados

- **Estado**: IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Estados contados unificados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: myActive só ativos
- **Existe hoje** (evidência da auditoria): myActive sem filtro de status (…:88)
- **Falta**: nada.
- **Reverificado (12/12/2026) — correção mergeada e viva**: a regressão de 10/12/2026 foi corrigida pela PR **#3774** (merge `0a3b2a7`, branch `claude/fix-dash025-myactive-open-261209-1230`), que criou `supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql`. Conferido em produção via `pg_proc.prosrc`: o `myActive` de `public.dashboard_contact_counts` hoje é `assigned_to = public.get_profile_id_for_user(auth.uid()) AND conversation_status = 'open'` — só conversa aberta. A proteção contra reintrodução existe na `main` em `scripts/ci/dashboard-contact-counts-myactive.unit.mjs` (falha se a última migration que redefine a função não mantiver `= 'open'`).
- **Verificação byte-a-byte**: última migration que define a função é `20261209040000`; o corpo em produção bate com ela (DASH-013 `pending` pela CTE `fila`, DASH-051 denominador do `slaRate`, trava E33, `deleted_at IS NULL` preservados).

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
## Aplicado em produção (12/12/2026)

`20261209040000_dash025_myactive_open_restaurar.sql` estava mergeada na `main` e **não aplicada** em
`tnnnlkbymytvtqngbbqh` (drift: produção parava em `20261209160000`). Aplicada via MCP e registrada em
`supabase_migrations.schema_migrations`. Verificado no `pg_get_functiondef` de
`public.dashboard_contact_counts`: `myActive` voltou a exigir `conversation_status = 'open'`.