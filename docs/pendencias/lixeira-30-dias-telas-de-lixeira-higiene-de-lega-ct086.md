# CT-086 — Lixeira 30 dias + telas de lixeira/higiene de legados

- **Estado**: ENTREGUE (código) — migration aguardando aplicação em produção
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Lixeira 30 dias + telas de lixeira/higiene de legados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Admin restaura/apaga de vez
- **Existe hoje** (evidência da auditoria): Soft delete existe; restauração só por SQL (runbook); grep restore_contact = 0
- **Falta**: nada em código — implementado em 13/12/2026 (ver "Entregue" abaixo).
- **Verificação byte-a-byte**: feita em 13/12/2026 contra produção (`tnnnlkbymytvtqngbbqh`): 5.663 contatos, 1.022 com `deleted_at`, 0 anonimizados, `restore_contact`/`purge_contact_by_lgpd` inexistentes antes desta migration; a lixeira viva estava **100% vencida** (todas com mais de 30 dias).

## Entregue (13/12/2026)

- `supabase/migrations/20261213120000_ct087_lixeira_contatos.sql` — 5 RPCs: `contact_trash_retention_days()`, `list_deleted_contacts(p_search,p_limit,p_offset)`, `restore_contacts(uuid[])`, `restore_contact(uuid)`, `expire_deleted_contacts(p_limit)`. Grants para `authenticated`/`service_role`, revogados de `PUBLIC`/`anon`; rollback documentado no topo. **Sem DDL de tabela e sem cron** (agendamento do expurgo fica com o dono — comando no comentário da migration).
- `src/hooks/crm/useContactTrash.ts` — `useContactTrash`, `useRestoreContacts`, `useExpireContactTrash`, invalidação de `contacts-kpi`/`contacts-type-counts`/`contacts-search`.
- `src/components/contacts/ContactTrashDialog.tsx` — painel da lixeira: busca com debounce, dias restantes com chip crítico (≤5), restaurar linha e em massa, "Expurgar vencidos", "Carregar mais", estados loading/erro/vazio.
- `src/components/contacts/ContactsTitleBar.tsx` + `ContactsView.tsx` + `contactPermissions.ts` — botão "Lixeira" na barra do módulo, gate `canOpenContactTrash` (admin/supervisor) e `refetch` + invalidação de agregados ao restaurar.
- `src/components/contacts/ContactDialogs.tsx` — texto de exclusão deixou de mentir ("não pode ser desfeita") e passou a citar a lixeira de 30 dias.
- `scripts/db-audit/ct086-lixeira-contatos.test.sh` — harness em PostgreSQL 17 descartável, 9 blocos verdes: lista só soft-deletados não expurgados, dias restantes corretos, busca por nome/telefone, agente comum barrado, restore dentro do prazo, recusa de vencido/expurgado, `restore_contact` devolve id, expurgo anonimiza preservando a linha e é idempotente, `anon` sem acesso.
- Testes de front: `useContactTrash.test.tsx` (5) e `ContactTrashDialog.test.tsx` (5) verdes; `tsc --noEmit` limpo.

## Decisões tomadas (e por quê)

- **Expurgo = anonimização, não `DELETE`** — é a política que já vigora em `lgpd_purge_por_prazo` (nome/telefone/e-mail/avatar/notas/tags/lead_origin zerados, `anonymized_at` marcado). Apagar a linha quebraria FKs de mensagens/negócios e a trilha de auditoria. Logo `expire_deleted_contacts` redige o dado pessoal e preserva o histórico.
- **Restaurar exige `is_admin_or_supervisor`**, igual à lixeira — `can_delete_contacts(uuid[])` não serve: ela retorna `TABLE(contact_id, can_delete)` e filtra `deleted_at IS NULL`, ou seja, devolve **zero linhas** para qualquer contato na lixeira (conferido em `pg_get_functiondef` em produção).
- **A trilha de auditoria da restauração já existia** — o trigger `audit_contact_deletion_change` grava `operation='restore'` quando `deleted_at` volta a NULL. Nada novo foi preciso.

## Pendente para o dono

- Agendar o `cron.schedule` do expurgo (`select public.expire_deleted_contacts();`, diário) — DDL/infra, regra 8: a PR fica aberta. Enquanto não agendar, o expurgo roda pelo botão "Expurgar vencidos".
- Aplicar a migration em produção (PR aberta aguardando o dono).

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