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
- **Estado**: ✅ ENTREGUE (13/12/2026 — issue #1265 fechada)
- **Falta**: nada — issue fechada e guarda de membership na main
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Verificação (13/12/2026)
- `gh issue view 1265` → **CLOSED** (*toggle_team_reaction aceita reação cross-team*);
- `supabase/migrations/20260930260000_team_reaction_membership_guard.sql` está na main.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: fechar issue
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: fechar issue
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4073 --> - **Estado**: ✅ ENTREGUE (13/12/2026 — issue #1265 fechada)
<!-- origem 4073 --> - **Falta**: nada — issue fechada e guarda de membership na main
<!-- origem 4073 --> ## Verificação (13/12/2026)
<!-- origem 4073 --> - `gh issue view 1265` → **CLOSED** (*toggle_team_reaction aceita reação cross-team*);
<!-- origem 4073 --> - `supabase/migrations/20260930260000_team_reaction_membership_guard.sql` está na main.
