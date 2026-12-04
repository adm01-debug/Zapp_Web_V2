# DASH-025 — Estados contados unificados

- **Estado**: ✅ ENTREGUE (04/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Estados contados unificados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: myActive só ativos
- **Existe hoje** (evidência da auditoria): myActive sem filtro de status (…:88)
- **Falta**: Predicados explícitos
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
---

## Implementado (04/12/2026)

Causa: `myActive` só excluía `resolved`/`archived`, então conversa `closed`/`pending`/`waiting`
continuava somando em "Minhas Conversas Ativas" — número diferente de "Conversas Abertas"
(`conversation_status = 'open'`) e que nunca zerava para o agente.

- `supabase/migrations/20261204050000_dash025_myactive_so_aberta.sql` reemite
  `dashboard_contact_counts` com `myActive` exigindo `conversation_status = 'open'`. O estoque
  (`pending`, `open`, `waiting`, `inService`) e o fluxo (`avgResponse`, `slaRate`) ficam como
  na DASH-024. Assinatura, STABLE, `search_path` e ACLs idênticos — nenhum GRANT/REVOKE.

**Validado em produção** dentro de `BEGIN` … `ROLLBACK`: a migration aplica sem erro e a
função resultante tem a assinatura de 4 argumentos inalterada. `scripts/db-audit/replay-local.sh`
→ `REPLAY=verde` (0 falha inesperada).
