# I-1265 — Reação cross-team no Team Chat

- **Estado**: ✅ ENTREGUE (conferido no banco de produção em 13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.11 Issues abertas do GitHub (15)

## Descrição e origem

Reação cross-team no Team Chat.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.11 Issues abertas do GitHub (15)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: issue ALTO
- **Existe hoje** (evidência da auditoria): Corrigido em supabase/migrations/20260930260000_team_reaction_membership_guard.sql
- **Falta**: nada no código — a issue #1265 do GitHub pode ser fechada.
- **Verificado em 13/12/2026**: `pg_get_functiondef(public.toggle_team_reaction)` em produção
  (projeto `tnnnlkbymytvtqngbbqh`) contém `RAISE EXCEPTION 'not_member'` — o guard de membership
  da migration `20260930260000_team_reaction_membership_guard.sql` está aplicado. Os triggers
  `team_reactions_dedup_guard` e `team_reactions_force_conversation_id` existem.

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- issue ALTO
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).