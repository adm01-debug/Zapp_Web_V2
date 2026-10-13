Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- `src/hooks/integrations/useTalkXSegments.ts` (RULE_FIELDS, campo `lead_origin`): passa a `comingSoon: true` — nenhum fluxo de criação do Zapp grava `public.contacts.lead_origin` (o contato derivado do WhatsApp carrega a origem só na projeção em memória) e o Zapp não edita contatos em massa, então um filtro por origem devolvia sempre vazio. É o "em breve" que o cartão pede enquanto houver contato sem valor: sai da estimativa e é barrado na publicação (falha fechada), igual a `lead_score`/`risk_score`.
- `src/adapters/evolutionAdapter.ts` (`derivedToConversationContact`): `lead_origin` de `null` para `'whatsapp'` — o contato derivado nasce de mensagem do WhatsApp, então o canal de entrada é o WhatsApp; `null` dizia "origem desconhecida" para um contato que veio do WhatsApp.
- `src/components/inbox/tabs/Crm360Tab.tsx` (card "Empresa"): mostra "Origem do lead", com "Sem origem" quando ausente/nulo — o inbox lê a linha do banco com `select('*')`, então o valor chega aqui; a leitura só precisa do tipo porque `ConversationContact` de `types/chat` ainda não declara a coluna.

## Prova
- vermelho antes: `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments.test.ts src/adapters/__tests__/evolutionAdapter.test.ts src/components/inbox/tabs/__tests__/Crm360Tab.test.tsx` → `Test Files 3 failed (3); Tests 5 failed | 41 passed (46)`
- verde depois: mesmo comando → `Test Files 3 passed (3); Tests 46 passed (46)`
- regressão vizinha: `npx vitest run src/components/talkx` → `Test Files 110 passed (110); Tests 949 passed (949)`; `npx vitest run src/adapters` → `Test Files 3 passed (3); Tests 14 passed (14)`

## O que NÃO fiz e por quê
- Não gravei `lead_origin` nas linhas reais de `contacts` na criação: os fluxos que inserem em `contacts` (`src/hooks/chat/useNewConversation.ts`, `src/components/contacts/useContactsCRUD.ts`) e o tipo `ConversationContact` de `src/types/chat.ts` estão FORA dos arquivos que o cartão permite tocar, e o Zapp não edita contato existente em massa — as linhas já criadas seguiriam nulas. Por isso o filtro fica "em breve", a alternativa que o CRITÉRIO DE PRONTO admite. Registrado em comentário no cartão.
