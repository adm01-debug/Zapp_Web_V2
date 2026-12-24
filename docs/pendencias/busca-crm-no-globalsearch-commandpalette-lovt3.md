# LOV-T3 — Busca CRM no GlobalSearch/CommandPalette

- **Estado**: ENTREGUE — NÃO IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.6 CRM externo (Singu) — integração, sincronização e segurança

## Descrição e origem

Busca CRM no GlobalSearch/CommandPalette.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.6 CRM externo (Singu) — integração, sincronização e segurança).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Resultados CRM com badge
- **Existe hoje** (evidência da auditoria): grep "crm" em GlobalSearch.tsx/CommandPalette.tsx = 0
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

flag

## Critério de aceite

- Resultados CRM com badge
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

A busca global ja cobre CRM. `src/components/inbox/useGlobalSearchData.ts:293` devolve resultados `type: 'contact'` (tabela `contacts`, com tags) e `:302-330` devolve `type: 'crm'` via RPC externa `search_contacts_advanced`, deduplicando por telefone e resolvendo o vinculo local em `crm_contact_links`. O `CommandPalette` continua so navegacao por desenho: ele e o command-K de views, nao a busca de dados.
Nenhuma linha de codigo alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
