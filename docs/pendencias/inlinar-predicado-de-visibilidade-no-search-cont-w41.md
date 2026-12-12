# W4-1 — Inlinar predicado de visibilidade no search_contacts

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada

## Descrição e origem

Inlinar predicado de visibilidade no search_contacts.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: -53% a -66%
- **Existe hoje** (evidência da auditoria): ainda chama can_edit_contact por linha (20260930450000:54)
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Busca mais lenta com base grande

## Dependências

Nenhuma registrada.

## Critério de aceite

- -53% a -66%
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- A definição vigente de `search_contacts` é `supabase/migrations/20260930450000_contacts_include_legacy_filter.sql:54` e **ainda chama `public.can_edit_contact(...)` por linha**.
- As tentativas anteriores de hoisting (`20260929780000_contacts_single_permission_predicate.sql`, `20260929810000_contacts_can_edit_contact_hoisted_params.sql`) foram sobrescritas pela migration de 30/09 — o ganho de −53% a −66% **não está na `main`**.
- Implementação aberta: PR #3824 (`perf(banco): inlina predicado de visibilidade em search_contacts`), BEHIND, na fila de merge.
- Continua **PARCIAL** até a #3824 entrar. Não reimplementar.
