# C100-94 — Seção "Contatos" no CLAUDE.md

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.1 Plano Contatos 100 etapas (29/09)

## Descrição e origem

Seção "Contatos" no CLAUDE.md.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.1 Plano Contatos 100 etapas (29/09)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 6 linhas: tipos canônicos, decisão Sicoob, exclusão via RPC, include_legacy, fonte de ícone/cor
- **Existe hoje** (evidência da auditoria): CLAUDE.md:577-582 só tem critério de visibilidade/include_legacy
- **Falta**: 4 linhas (6 tipos, Sicoob, delete_contact, contactTypeConfig.tsx)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Próximos agentes podem reintroduzir tipo extinto ou exclusão direta

## Dependências

Aprovação do Joaquim (hook de arquivo protegido)

## Critério de aceite

- 6 linhas: tipos canônicos, decisão Sicoob, exclusão via RPC, include_legacy, fonte de ícone/cor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação e entrega (12/12/2026)

- **Estado**: IMPLEMENTADO.
- **Correção de endereço**: `CLAUDE.md` hoje é uma única linha (`@AGENTS.md`); a seção de contatos vive em `docs/agentes/regras-dominio.md`, que o `AGENTS.md:96` manda ler ao mexer em contatos. Foi lá que as 4 linhas faltantes entraram — escrever em `CLAUDE.md` (include) duplicaria a mesma regra em dois lugares.
- **Linhas acrescentadas em `docs/agentes/regras-dominio.md` (seção "Contatos")**:
  1. **6 tipos canônicos** (`cliente`, `fornecedor`, `transportadora`, `colaborador`, `prestador_servico`, `parceiro` — `CONTACT_TYPES`, `src/utils/whatsappFileTypes.ts:285`), com `Lead`/`Sicoob Gifts`/`Outros` extintos por D2/D4.
  2. **Decisão Sicoob (D2)** — trigger `notify_sicoob_on_reply` dropado (`20260929380000`), edges `sicoob-bridge*` órfãs: não recriar canal/tipo/webhook.
  3. **Exclusão só via RPC `delete_contact` / `delete_contacts`** — soft delete (`deleted_at`) + `can_edit_contact` + limpeza das marcas do copiloto na mesma transação (LGPD CV-115, `supabase/migrations/20261209160000_copilot_supervisor_catalogo_optin.sql:205`); front em `src/components/contacts/useContactsCRUD.ts:251`.
  4. **Fonte única de ícone/cor** — `src/components/contacts/contactTypeConfig.tsx` + `contactTypeOrder.ts`; nunca hex/HSL solto.
- **Verificação**: conferência no código citado (linhas acima, lidas na `main` `ec45c84682b`); mudança é só documental, sem teste executável no repo para texto de markdown.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3877 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3877 --> ## Reverificação e entrega (12/12/2026)
<!-- origem 3877 --> - **Estado**: IMPLEMENTADO.
<!-- origem 3877 --> - **Correção de endereço**: `CLAUDE.md` hoje é uma única linha (`@AGENTS.md`); a seção de contatos vive em `docs/agentes/regras-dominio.md`, que o `AGENTS.md:96` manda ler ao mexer em contatos. Foi lá que as 4 linhas faltantes entraram — escrever em `CLAUDE.md` (include) duplicaria a mesma regra em dois lugares.
<!-- origem 3877 --> - **Linhas acrescentadas em `docs/agentes/regras-dominio.md` (seção "Contatos")**:
<!-- origem 3877 -->   1. **6 tipos canônicos** (`cliente`, `fornecedor`, `transportadora`, `colaborador`, `prestador_servico`, `parceiro` — `CONTACT_TYPES`, `src/utils/whatsappFileTypes.ts:285`), com `Lead`/`Sicoob Gifts`/`Outros` extintos por D2/D4.
<!-- origem 3877 -->   2. **Decisão Sicoob (D2)** — trigger `notify_sicoob_on_reply` dropado (`20260929380000`), edges `sicoob-bridge*` órfãs: não recriar canal/tipo/webhook.
<!-- origem 3877 -->   3. **Exclusão só via RPC `delete_contact` / `delete_contacts`** — soft delete (`deleted_at`) + `can_edit_contact` + limpeza das marcas do copiloto na mesma transação (LGPD CV-115, `supabase/migrations/20261209160000_copilot_supervisor_catalogo_optin.sql:205`); front em `src/components/contacts/useContactsCRUD.ts:251`.
<!-- origem 3877 -->   4. **Fonte única de ícone/cor** — `src/components/contacts/contactTypeConfig.tsx` + `contactTypeOrder.ts`; nunca hex/HSL solto.
<!-- origem 3877 --> - **Verificação**: conferência no código citado (linhas acima, lidas na `main` `ec45c84682b`); mudança é só documental, sem teste executável no repo para texto de markdown.

