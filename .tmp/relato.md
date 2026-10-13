Especialista: iris

## O que mudou e por quê
- `src/components/inbox/RealtimeCollaboration.tsx`: o handoff do painel do contato deixou de fazer `update({assigned_to})` e `insert` em `contact_notes` sem conferir `error`/linhas afetadas. Agora valida `contactId` como UUID (`^…$`), usa a MESMA RPC atômica do chat (`transfer_conversation`, migration 20261005185729 — UPDATE do contato + INSERT do evento na mesma transação) e REJEITA em qualquer falha: erro da RPC (RLS/contato inexistente) e RPC sem evento gravado (zero linhas) viram `throw`. A nota interna é conferida à parte porque o painel lê `contact_notes`; se só ela falhar, retorna `{ noteSaved: false }` (sucesso parcial) e invalida `['internal-notes', contactId]` no sucesso.
- `src/components/inbox/collaboration/HandoffDialog.tsx`: `onHandoff` passou a devolver `Promise<HandoffResult>`; o diálogo mostra `toast.success` só com `noteSaved: true`, `toast.warning('Conversa transferida, mas a nota não pôde ser salva.')` no sucesso parcial e `toast.error` + diálogo ABERTO quando o callback rejeita (antes mostrava "Conversa transferida com sucesso!" até com a policy de UPDATE negando em silêncio).
- `src/components/inbox/collaboration/__tests__/`: dois testes novos (regressão do falso sucesso, caminho do painel).

## Decisões do cartão
- Ponto 1/2: o `TransferDialog` do chat usa a RPC `transfer_conversation` e a migration 20261005185729 está integrada na branch (é o único caminho de escrita de transferência do chat; `ChatTransferContract.test.tsx` prova isso), então usei a MESMA RPC aqui em vez do `.update().select('id').maybeSingle()` da V3 — assim o painel e o chat têm semântica idêntica e a escrita segue atômica.
- TR2 `t_6e081e3d` (hook `useTransferConversation`) está em `todo` e não integrou: não criei hook nenhum (arquivo fora dos meus limites) — o cartão do painel chama a RPC direto e confere o resultado.
- Ponto 3: mantive o segundo caminho (popover "Adicionar participante" → painel do contato). Ele não é redundante com o `TransferDialog`: aqui o destino é um colega escolhido na lista e a nota vira nota interna do contato; lá o destino é agente OU fila. Não unifiquei porque a união exigiria mudar o `TransferDialog` fora dos meus limites — registrado aqui como decisão.

## Prova
- vermelho antes (componentes antigos restaurados de `HEAD` via `git show`, só os testes novos no lugar): `npx vitest run src/components/inbox/collaboration/__tests__/RealtimeCollaboration.handoff.test.tsx src/components/inbox/collaboration/__tests__/HandoffDialog.test.tsx` → `Test Files 2 failed (2)`; `Tests 8 failed | 2 passed (10)` (ex.: `AssertionError: promise resolved "undefined" instead of resolving`; `tabela inesperada no teste: contacts`, provando que o código antigo escrevia direto em `contacts` e voltava sem resultado).
- verde depois (mesmo comando, código novo): `Test Files 2 passed (2)`; `Tests 10 passed (10)`.
- vizinhos que compartilham o caminho de transferência: `npx vitest run src/components/inbox/__tests__/ChatTransferContract.test.tsx src/hooks/chat/__tests__/useConversationActions.test.ts src/components/inbox/__tests__/ChatPanel.ligar.test.tsx` → `Test Files 3 passed (3)`; `Tests 23 passed (23)`.

## O que NÃO fiz e por quê
- Não criei migration nem SQL: a RPC `transfer_conversation` já existe e já foi provada no banco local por `supabase/tests/transfer_conversation_atomicidade.sql`. Nada de banco mudou aqui.
- Não mexi em `ChatPanel.tsx`, `contact-details/ContactActionButtons.tsx` nem em hooks: fora dos arquivos que o cartão permite.
- Nenhum log com telefone, token ou texto de mensagem: o aviso de falha da nota é uma linha fixa, sem payload.
