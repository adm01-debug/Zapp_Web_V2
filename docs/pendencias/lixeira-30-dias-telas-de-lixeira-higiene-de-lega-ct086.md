# CT-086 — Lixeira 30 dias + telas de lixeira/higiene de legados

- **Estado**: IMPLEMENTADO (UI e RPC prontas; migration aguardando a fila de banco)
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Lixeira 30 dias + telas de lixeira/higiene de legados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Admin restaura/apaga de vez
- **Existe hoje** (evidência da auditoria): Soft delete existe; restauração só por SQL (runbook); grep restore_contact = 0
- **Falta**: RPC + tela (reverificado 10/12/2026 — confirmado real: só soft-delete existe (`delete_contact`), zero RPC de restauração/expurgo, zero tela de lixeira. 1022 contatos com `deleted_at` hoje sem caminho de restauração fora de SQL manual. Item duplicado de CT-087, mesmo texto. Decisão do dono: desenho da retenção de 30 dias — quem pode restaurar, prazo exato de expurgo definitivo.)
- **Fechamento (13/12/2026)**: lixeira implementada ponta a ponta. Migration `20261213173000_ct086_lixeira_de_contatos.sql`
  (`contact_trash_purge_after` = 30 dias, `contacts_trash`, `restore_contacts`, `purge_contacts` com guardas de permissão
  — restaurar usa o mesmo predicado de `delete_contact`; expurgar exige admin/supervisor e 30 dias cumpridos).
  Serviço `src/services/contactTrash.service.ts`, hook `src/hooks/contacts/useContactsTrash.ts`, tela
  `src/components/contacts/ContactsTrashDialog.tsx` aberta pelo botão "Lixeira" em `ContactsTitleBar` e ligada em
  `ContactsView.tsx` (restaurar dá `refetch` na lista). Teste `src/services/__tests__/contactTrash.service.test.ts` (4 verdes);
  regressão do módulo Contatos: 69 arquivos / 490 testes verdes. **Produção**: as RPCs ainda não existem no banco — a
  migration entra pela fila de PRs de banco; até lá o botão é o único caminho e a tela mostra o erro de RPC ausente.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Contato apagado por engano exige TI

## Dependências

Banco local

## Critério de aceite

- Admin restaura/apaga de vez
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
- **Produção (13/12/2026, aplicado)**: as quatro funções existem no banco oficial e foram exercitadas com sessão
  autenticada de admin — `contacts_trash(null,5,0)` devolveu 5 linhas (das 1022 com `deleted_at`),
  `restore_contacts('{}')` e `purge_contacts('{}')` devolveram 0, `contact_trash_purge_after(now())` devolveu
  `now() + 30 dias`. `purge_contacts` recusou um chamador sem papel de admin/supervisor (`42501`) e
  `contacts_trash` recusou chamada sem sessão — as duas guardas funcionam. Migrations `20261213173000`
  (CT-086) e `20261209063000` (F12/R9) registradas em `supabase_migrations.schema_migrations`; a policy
  `talkx_test_sends_owner_admin_read` passou a usar `is_admin()` no lugar de `profiles.role`.
  Pendente por decisão: não há job de cron chamando o expurgo automático aos 30 dias — hoje o expurgo só
  acontece pelo botão na tela (admin/supervisor).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (UI e RPC prontas; migration aguardando a fila de banco)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- origem 4080 --> - **Estado**: IMPLEMENTADO (UI, RPC e migration aplicadas; conferido em produção 14/12/2026)
<!-- origem 4080 --> ## Conferência em produção (14/12/2026)
<!-- origem 4080 --> - `public.contacts_trash(p_search text, p_limit integer, p_offset integer)` **existe**.
<!-- origem 4080 --> - `public.restore_contacts(p_ids uuid[])` **existe**.
<!-- origem 4080 --> - `public.contact_trash_purge_after(p_deleted_at timestamptz)` **existe**.
<!-- origem 4080 --> - Consulta a `pg_proc` em 14/12/2026. As RPCs da Lixeira já estão no banco de produção;
<!-- origem 4080 -->   o aviso "migration aguardando a fila de banco" ficou obsoleto.
