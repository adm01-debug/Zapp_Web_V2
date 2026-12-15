# U03 — Chip "E-mail (n)" na barra de abas do chat

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.9 E-mail — alertas de não lido (U01–U12)

## Descrição e origem

Chip "E-mail (n)" na barra de abas do chat.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.9 E-mail — alertas de não lido (U01–U12)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar
- **Prova de hoje**: src/components/inbox/chat/ConversationTabs.tsx:8 importa e :145 renderiza <EmailUnreadChip count={emailUnread.count} onOpen={emailUnread.onOpen} />; a prop é alimentada em src/components/inbox/RealtimeInboxView.tsx:225 (useContactUnreadEmails(inbox.selectedContactId)) e :419 (emailUnread={{ count: unreadEmails, onOpen: abrirEmailDoContato }}); chip só com count>0 e com teste src/components/inbox/__tests__/RealtimeInboxView.emailChip.test.tsx; src/components/inbox/chat/EmailUnreadChip.tsx:34-60 (aria-label com a contagem real, 99+ no visível).

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Só quando > 0
- **Existe hoje** (evidência da auditoria): ConversationTabs.tsx sem e-mail; useContactUnreadEmails.ts:75 sem consumidor
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente não percebe que o cliente mandou e-mail enquanto conversa no WhatsApp

## Dependências

Nenhuma registrada.

## Critério de aceite

- Só quando > 0
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).