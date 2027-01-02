# CT-061 — Conversar com um toque

- **Estado**: IMPLEMENTADO (conferido em 31/12/2026)
- **Em andamento**: PR #3949 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Conversar com um toque.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Card, lista e ficha
- **Existe hoje** (evidência da auditoria): "Conversar" em card/lista/tabela (ContactContentArea)
- **Falta**: Medir 1 toque na ficha nova
- **Fechamento (13/12/2026)**: medido no código — o botão **Conversar** já existe e chama `onOpenChat(contact.id)`
  nas quatro superfícies: card (`ContactCard`), lista (`ContactListItem`), tabela (`ContactsTable.tsx:309`) e a ficha
  (`ContactDetailPanel.tsx:661`, botão primário ao lado de Editar, largura total no mobile). Um toque abre o inbox.
  Ponto cego do card: **zero teste** cobria o toque na ficha ? adicionado `ContactDetailPanel.ct061.test.tsx`
  provando que um clique dispara `onOpenChat` com o id do contato. Nada a reimplementar.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

- **Conferido em 31/12/2026**: "Conversar" está no card, na lista, na tabela e na ficha, com o teste
  `ContactDetailPanel.ct061.test.tsx`.

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Card, lista e ficha
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).