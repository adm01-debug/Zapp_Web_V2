- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 67s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (11/10 11:08, gerados por máquina: valem mais que números escritos à mão)
```
 .../chat/__tests__/useMessageFavorites.test.tsx    | 143 ++++++++++++++++
 src/hooks/chat/__tests__/useMessagePins.test.tsx   | 175 +++++++++++++++++++
 src/hooks/chat/__tests__/useRemindMessage.test.tsx |  98 +++++++++++
 src/hooks/chat/__tests__/useReportMessage.test.tsx | 105 ++++++++++++
 src/hooks/chat/useMessageFavorites.ts              | 137 +++++++++++++++
 src/hooks/chat/useMessagePins.ts                   | 188 +++++++++++++++++++++
 src/hooks/chat/useRemindMessage.ts                 |  73 ++++++++
 src/hooks/chat/useReportMessage.ts                 | 129 ++++++++++++++
 8 files changed, 1048 insertions(+)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 16 passed (16)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:verifyHmac|signature

Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- `src/hooks/chat/useMessageFavorites.ts` (NOVO): `useMessageFavorites(contactId)` lê o conjunto de favoritas da conversa numa única ida (join `messages!inner(contact_id)`); `useToggleMessageFavorite()` chama a RPC `toggle_message_favorite` com atualização otimista e rollback (`cancelQueries` + snapshot + `setQueriesData`, restaura no `onError`, invalida no `onSettled`).
- `src/hooks/chat/useMessagePins.ts` (NOVO): `useMessagePins(contactId)` lista as fixadas com ordem determinística (`pinned_at` desc e `id` desc como desempate — nunca só `.order('pinned_at')`); assina realtime no padrão do app (`channel('message-pins:<contato>')` + `postgres_changes` com `filter: contact_id=eq.<contato>` → invalida), com `removeChannel` na limpeza; `pin`/`unpin` otimistas com rollback; `PIN_LIMIT = 3` exportado.
- `src/hooks/chat/useReportMessage.ts` (NOVO): `useReportMessage(contactId)` chama `report_message`; lê as denúncias anteriores do usuário e barra duplicidade localmente (a RPC é idempotente e devolve o id existente sem erro); motivos `'spam' | 'improprio' | 'urgencia' | 'outro'`.
- `src/hooks/chat/useRemindMessage.ts` (NOVO): `useRemindMessage()` chama `remind_me_about_message` com `p_remind_at` em ISO, aceitando `string | Date`.
- Erros traduzidos para a tela em cada hook: `pin_limit_reached` → "Limite de 3 mensagens fixadas por conversa"; `message_not_visible`/`not_authenticated`/`auth_required`/SQLSTATE 42501 → "Você não tem permissão para esta ação nesta mensagem"; `invalid_report_reason`/`invalid_report_note`; duplicidade → "Você já reportou esta mensagem"; `remind_at_in_past`/`remind_at_too_far`.
- 4 arquivos de teste em `src/hooks/chat/__tests__/`: chamam os hooks REAIS com client simulado (react-query real), cobrindo otimismo ANTES da RPC responder (RPC segurada), rollback com releitura derrubada (prova que o valor restaurado é o que sobrou), realtime por contato, limite de 3, falta de permissão, motivo inválido, já reportada e as bordas de data.

## Prova
- vermelho antes: `npx vitest run src/hooks/chat/__tests__/useMessage*.test.tsx src/hooks/chat/__tests__/useReportMessage.test.tsx src/hooks/chat/__tests__/useRemindMessage.test.tsx` (sem os hooks) → `Error: Failed to resolve import "@/hooks/chat/useReportMessage" ...` / `Test Files 4 failed (4); Tests no tests`
- verde depois: mesma execução → `Test Files 4 passed (4); Tests 16 passed (16)`
- tipos: `npx tsc --noEmit -p tsconfig.json` → exit 0, saída vazia
- lint dos 8 arquivos: `npx eslint <8 arquivos>` → exit 0, saída vazia

## O que NÃO fiz e por quê
- Não criei tabela, RPC nem migration: banco é dos cartões pais (t_3f7a2b9b, t_f025e4be) e não é a minha área.
- Não toquei `src/integrations/supabase/types.ts` (é dos cartões de banco) nem `src/hooks/chat/index.ts` (fora de ARQUIVOS QUE PODE TOCAR): os hooks consomem as tabelas/RPCs novas por um cast local tipado e comentado, com precedente no repositório (`src/hooks/inbox/useConnectionsManager.ts:306`, t_ae0a55a6). O export no barrel fica para o cartão de telas, que liga as ações à conversa.
- Não mudei nenhum hook existente: `git status` antes do commit só mostra os 8 arquivos novos.
- Motivo do nome `'improprio'`: o CONTRATO do cartão manda esse valor; o pai hoje tem `conteudo_improprio` no CHECK e será alinhado no [refazer]. Registrado em comentário no código e no cartão.
