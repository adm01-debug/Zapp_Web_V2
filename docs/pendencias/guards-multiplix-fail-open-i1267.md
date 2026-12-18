# I-1267 — Guards Multiplix fail-open

- **Estado**: ✅ ENTREGUE (conferido no banco de produção em 13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.11 Issues abertas do GitHub (15)

## Descrição e origem

Guards Multiplix fail-open.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.11 Issues abertas do GitHub (15)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: issue MÉDIO
- **Existe hoje** (evidência da auditoria): Corrigido em 20260930300000_multiplix_guards_fail_closed.sql
- **Falta**: fechar issue
- **Verificado em 13/12/2026**: `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql`
  traz o predicado fail-closed (`current_user <> 'authenticated'` + `RAISE EXCEPTION
  'multiplix_guard_auth_role_undefined'` quando a claim falta) nos dois triggers. Em produção,
  `pg_get_functiondef` das duas funções contém a exceção: `enforce_multiplix_dispatch_mutability`
  = true, `enforce_multiplix_recipient_mutability` = true (consulta em `pg_proc` do projeto
  `tnnnlkbymytvtqngbbqh`, 13/12/2026).
- **Falta**: nada no código — a issue #1267 do GitHub pode ser fechada.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- issue MÉDIO
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
- **Estado**: ✅ ENTREGUE (13/12/2026 — migration na main + issue fechada)
- **Falta**: nada — correção em migration e issue #1267 fechada
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Verificação (13/12/2026)
- `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` existe na main;
- `gh issue view 1267` → **CLOSED**.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4073 --> - **Estado**: ✅ ENTREGUE (13/12/2026 — migration na main + issue fechada)
<!-- origem 4073 --> - **Falta**: nada — correção em migration e issue #1267 fechada
<!-- origem 4073 --> ## Verificação (13/12/2026)
<!-- origem 4073 --> - `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` existe na main;
<!-- origem 4073 --> - `gh issue view 1267` → **CLOSED**.
