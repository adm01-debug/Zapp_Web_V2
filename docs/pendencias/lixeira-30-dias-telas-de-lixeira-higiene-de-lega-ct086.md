# CT-086 — Lixeira 30 dias + telas de lixeira/higiene de legados

- **Estado**: ENTREGUE — IMPLEMENTADO (UI e RPC prontas; migration aguardando a fila de banco)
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

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
