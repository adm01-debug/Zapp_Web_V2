Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/hooks/inbox/useRealtimeInbox.ts: o contato aberto (o que suprime som/toast em
  `notifyAboutIncomingMessage`) passou a ter UMA fonte — `selectedContactId`. Um `useEffect`
  chama `setSelectedContact(selectedContactId ?? null)` e, para id não nulo, `markAsRead(id)`
  sempre que o id muda. Assim os caminhos que trocam a seleção sem passar por
  `handleSelectConversation` — nova conversa (NewConversationModal), "Voltar" no celular
  (`setSelectedContactId(null)`) e expandir o PiP — deixam de prender o ref no contato anterior.
- src/hooks/inbox/useRealtimeInbox.ts: `handleSelectConversation` ficou só com
  `setSelectedContactId(contactId)` — as chamadas manuais de `setSelectedContact` e `markAsRead`
  que agora são do efeito saíram dali (não há duplicidade).
- src/hooks/inbox/__tests__/useRealtimeInbox.aviso-conversa-aberta.test.tsx: teste novo que
  dirige o hook real trocando o id e observa o notificador REAL (`useRealtimeNotifications`), não
  um dublê da regra de supressão.

## Prova
- vermelho antes: `git checkout -- src/hooks/inbox/useRealtimeInbox.ts && npx vitest run src/hooks/inbox/__tests__/useRealtimeInbox.aviso-conversa-aberta.test.tsx`
  → `Tests  2 failed (2)` — `expected [ "c-new" ] / received undefined` (sem o efeito, o hook não
  anuncia nada ao notificador quando o id muda fora de `handleSelectConversation`).
- verde depois: `npx vitest run src/hooks/inbox/__tests__/useRealtimeInbox.aviso-conversa-aberta.test.tsx`
  → `Test Files  1 passed (1); Tests  2 passed (2)`.
- regressão: `npx vitest run src/hooks/inbox/__tests__/useRealtimeInbox.aviso-conversa-aberta.test.tsx
  src/hooks/inbox/__tests__/useRealtimeInbox.sendAudio.test.tsx
  src/hooks/inbox/__tests__/useRealtimeInbox.reply.test.tsx
  src/hooks/inbox/__tests__/useRealtimeInbox.selectedMessagesError.test.tsx
  src/hooks/inbox/__tests__/useRealtimeInbox.offline-cache.test.tsx
  src/components/inbox/__tests__/RealtimeInboxView.mobile-nova-conversa.test.tsx`
  → `Test Files  6 passed (6); Tests  18 passed (18)`.

## O que os dois testes provam
- Teste 1 (aviso volta): com `c1` aberto, a mensagem do `c1` é suprimida (som não toca); depois de
  o id virar `null` ("Voltar"), a mesma mensagem passa a tocar o som do aviso. Prova que o "Voltar"
  solta o contato que estava aberto.
- Teste 2 (nova conversa): o id muda para `c-new` sem passar por `handleSelectConversation` → o hook
  chama `markAsRead('c-new')` e anuncia `c-new` ao notificador; a mensagem do `c-new` fica suprimida.
  Prova que a conversa criada pelo modal suprime o aviso e zera as não lidas.

## O que NÃO fiz e por quê
- Não toquei em src/components/inbox/RealtimeInboxView.tsx (parte do PH-45): lá as chamadas manuais
  duplicadas de `setSelectedContact`/`markAsRead` (efeito de contato pendente e caminho da nova
  conversa) ficam como estão; com o efeito do hook elas são redundantes e idempotentes, e a limpeza
  é do PH-45.
