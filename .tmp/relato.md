Especialista: hugo (area-front-hooks)

## O que mudou e por quê
- src/hooks/tasks/useMyWorkItems.ts: o `select` do embed do contato passou de
  `contact:contacts!conversation_tasks_contact_id_fkey(id,name,phone,avatar_url)` para
  `(...,contact_type)`. Mesma consulta, mesma FK, sem consulta nova nem banco novo
  (etapa 068 — o "Cliente" da Agenda precisa do tipo do contato junto da foto).
- src/hooks/tasks/workItem.types.ts: `WorkItemContact` ganhou `contact_type?: string | null`
  (opcional, como o critério pede; a coluna `contacts.contact_type` é text nullable).
- O mapeamento `toWorkItem` já espelha o embed inteiro (`contact ?? null`), então o campo
  viaja sozinho — nenhuma linha de mapeamento precisou mudar.

## Prova
- vermelho antes: `npx vitest run src/hooks/tasks/__tests__/useMyWorkItems.test.tsx -t contact_type`
  → `AssertionError: expected '*, contact:contacts!conversation_task…' to contain 'contact_type'`
  (`Received: "*, contact:contacts!conversation_tasks_contact_id_fkey(id,name,phone,avatar_url)"`).
- verde depois: `npx vitest run src/hooks/tasks/__tests__/useMyWorkItems.test.tsx`
  → `Test Files 1 passed (1); Tests 23 passed (23)`.

## Casos de teste deste cartão (nome exato, dentro do arquivo citado)
- `mapeia o tipo do contato embutido no join (contact_type)` — COM tipo: o contato do embed
  traz `contact_type: 'fornecedor'` e o item sai com `.contact.contact_type === 'fornecedor'`;
  também confere que o `select` pede a coluna.
- `mantem contact_type nulo quando o contato nao tem tipo` — SEM tipo: `contact_type: null`
  chega como `null` no item (não vira string nem quebra o mapeamento).

## O que NÃO fiz e por quê
- Nenhuma tela/componente tocado: o cartão é do lado dados (só o `select` e o tipo). Quem
  renderiza o rótulo "Cliente" é do worker (telas).
- Nada de realtime/paginação: o canal do realtime já invalida a query inteira e o embed vem
  inteiro do servidor; a leitura é paginada com desempate por `id` (não mexi).
