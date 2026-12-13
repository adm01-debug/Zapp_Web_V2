# CT-086 — Lixeira 30 dias + telas de lixeira/higiene de legados

- **Estado**: ENTREGUE (restaurar + listar; expurgo de 30 dias segue como decisão do dono)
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

## Entrega (13/12/2026)

O que existia: só `delete_contact` / `delete_contacts` (soft delete). Nenhum caminho de volta.

O que foi entregue (`supabase/migrations/20261213120000_ct086_lixeira_restaurar_contato.sql`):

| Peça | O que faz |
|---|---|
| `restore_contact(p_id uuid)` | desfaz o soft delete de um contato; recusa contato ativo, inexistente ou fora do alcance |
| `restore_contacts(p_ids uuid[])` | o mesmo em lote; devolve quantas linhas voltaram |
| `list_deleted_contacts(p_search, p_limit, p_offset)` | lixeira paginada (admin/supervisor) com `deleted_at` e quem excluiu |

Permissão: **a mesma do delete** — `can_edit_contact` com os parâmetros hoisted da versão vigente. Quem podia excluir pode restaurar; ninguém ganha alcance novo. `list_deleted_contacts` é `SECURITY DEFINER` porque a policy de SELECT de `contacts` esconde `deleted_at IS NOT NULL` (sem isso a lixeira viria sempre vazia). `anon` e `PUBLIC` ficam sem `EXECUTE`.

UI: botão **Lixeira** na barra de título de Contatos (só admin/supervisor), diálogo com busca, seleção múltipla, restaurar por linha e restaurar todos; ao restaurar, a lista de contatos e os agregados são refeitos. Arquivos: `src/hooks/crm/useContactTrash.ts`, `src/components/contacts/ContactTrashDialog.tsx`, `ContactsTitleBar.tsx`, `ContactsView.tsx`, `src/integrations/supabase/types.ts`.

Evidência executada:
- `bunx vitest run src/hooks/crm/__tests__/useContactTrash.test.tsx` → 5/5 verdes
- `bunx vitest run src/components/contacts/__tests__/ContactTrashDialog.test.tsx` → 3/3 verdes
- `bunx vitest run src/components/contacts` → 68 arquivos / 486 testes verdes
- `bunx tsc -b --force` → sem `error TS`
- `bash scripts/db-audit/ct086-contact-trash.test.sh` (PostgreSQL 17 descartável, arquivo real da migration) → 31 asserções verdes: RED→GREEN, ACL, teto de paginação, paridade de permissão com o delete, reaplicação
- `node scripts/ci/lint-ratchet.mjs` → 0 dívida nova; `actionlint` no `db-guard.yml` → OK; `check-test-inventory.mjs` → OK

Nada nesta entrega apaga dado: restaurar apenas zera `deleted_at` (contato, mensagens e histórico ficam). As linhas derivadas de copilot que o delete vigente remove não voltam, são recalculadas pelos jobs.

**Continua como decisão do dono** (não implementado, de propósito): expurgo definitivo aos 30 dias (prazo exato, quem pode apagar de vez, o que fazer com mensagens/arquivos do contato expurgado). Sem esse desenho, qualquer expurgo automático destruiria dado de forma irreversível — por isso a migration não inclui nenhuma rotina de purga.
