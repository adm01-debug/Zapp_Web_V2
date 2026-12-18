# I-1266 — get_team_messages_page quebrada / recursão tcm_select_own

- **Estado**: ✅ ENTREGUE (conferido no banco de produção em 13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.11 Issues abertas do GitHub (15)

## Descrição e origem

get_team_messages_page quebrada / recursão tcm_select_own.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.11 Issues abertas do GitHub (15)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: issue ALTO
- **Existe hoje** (evidência da auditoria): Corrigido em 20260930280000_team_rpc_ambiguity_and_tcm_recursion.sql (a própria migration diz "nenhum chamador em src/")
- **Falta**: nada no código — a issue #1266 do GitHub pode ser fechada. O RPC segue sem chamador em `src/` (C-04), o que é card separado.
- **Verificado em 13/12/2026**: em produção, `pg_policies` mostra `tcm_select_own` com `cmd=SELECT`
  e `qual` que **não** referencia `team_conversation_members` (auto-ref = false) — a recursão 42P17
  não pode mais acontecer. O helper `is_team_conversation_member` (SECURITY DEFINER) existe e é quem
  resolve o membership. `get_team_messages_page(p_conversation_id uuid, p_before_id uuid, p_limit
  integer)` está publicada.

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- issue ALTO
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
- **Estado**: ✅ ENTREGUE (13/12/2026 — issue fechada)
- **Falta**: nada — issue #1266 fechada; uso da RPC é acompanhado pelo C-04
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Verificação (13/12/2026)
- `gh issue view 1266` → **CLOSED** (*get_team_messages_page quebrada e tcm_select_own com recursão infinita*);
- o `Falta: fechar issue` era acompanhamento; o uso (ou não) da RPC segue no card C-04.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: fechar issue (RPC segue sem uso — C-04)
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: fechar issue (RPC segue sem uso — C-04)
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4073 --> - **Estado**: ✅ ENTREGUE (13/12/2026 — issue fechada)
<!-- origem 4073 --> - **Falta**: nada — issue #1266 fechada; uso da RPC é acompanhado pelo C-04
<!-- origem 4073 --> ## Verificação (13/12/2026)
<!-- origem 4073 --> - `gh issue view 1266` → **CLOSED** (*get_team_messages_page quebrada e tcm_select_own com recursão infinita*);
<!-- origem 4073 --> - o `Falta: fechar issue` era acompanhamento; o uso (ou não) da RPC segue no card C-04.
