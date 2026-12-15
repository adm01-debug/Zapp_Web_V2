# W4-1 — Inlinar predicado de visibilidade no search_contacts

- **Estado**: PARCIAL — corrigido na PR #3824 (aguarda merge; DDL = dono)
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

## Encaminhamento (13/12/2026)

Implementação pronta na PR **#3824**
(`supabase/migrations/20261210120000_w41_inline_visibility_predicate_search_contacts.sql`,
que também atualiza este documento). Não refazer: acompanhar #3824.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: PARCIAL — corrigido na PR #3824 (aguarda merge; DDL = dono)
## Encaminhamento (13/12/2026)
Implementação pronta na PR **#3824**
(`supabase/migrations/20261210120000_w41_inline_visibility_predicate_search_contacts.sql`,
que também atualiza este documento). Não refazer: acompanhar #3824.
