Especialista: hugo

## O que mudou e por quê
- src/hooks/chat/useMessageSignature.ts — `applySignature` agora é IDEMPOTENTE: monta o prefixo `*Nome:*\n` e só o insere quando o texto ainda não começa por ele (aplicar duas vezes não empilha). Vazio literal (`''`) continua voltando vazio. E o nome do agente passa a vir de `useAuth()` — a chamada de REDE `supabase.auth.getUser()` que rodava a cada montagem do `ChatPanel` foi removida (a identidade já está resolvida no contexto de autenticação). Motivo: paridade V3→V2 do cartão.
- src/hooks/chat/__tests__/useMessageSignature.test.ts — teste NOVO de unidade do hook real. Cobre: (1) a identidade vem do `useAuth` e `auth.getUser` NÃO é chamado (nem com usuário deslogado, quando não há consulta nenhuma a `profiles`); (2) `job_title` entra no prefixo; (3) idempotência — aplicar duas e três vezes seguidas mantém um único prefixo; (4) texto já assinado volta intacto; (5) vazio literal sem assinatura; (6) alternância persistida em `chat_signature_enabled` e montagem já desligada.
- src/components/inbox/chat/__tests__/ChatInputArea.limite-enter.test.tsx — ajuste de FRONTEIRA (nenhuma expectativa alterada). Esse teste monta o `useMessageSignature` REAL e alimentava a identidade por `supabase.auth.getUser`; como o hook passou a usar `useAuth`, dublei `useAuth` (identidade já resolvida) e completei o mock de `@/lib/logger` com `getLogger` (importado em cadeia pelo `useAuth`). Fica fora da pasta do hook e está aqui explicitamente porque a mudança de fronteira do hook o alcança.

## Prova
- vermelho antes (teste novo contra o hook da base, sem a correção): `npx vitest run src/hooks/chat/__tests__/useMessageSignature.test.ts` → `Tests 6 failed | 3 passed (9)`
- verde depois: `npx vitest run src/hooks/chat/__tests__/useMessageSignature.test.ts src/components/inbox/chat/__tests__/ChatInputArea.limite-enter.test.tsx` → `Test Files 2 passed (2); Tests 17 passed (17)`
- verificação do cartão: `zapp-verify . --rapido` (rodado pelo `hermes-tarefa-fechar`, linha de resultado no bloco FATOS MEDIDOS).

## O que NÃO fiz e por quê
- Não mexi em arquivo de outro cartão. O único arquivo fora de `src/hooks/chat/**` é o teste do `ChatInputArea`, ajustado só na fronteira de identidade (mock de `useAuth`) — nenhuma asserção do teste foi mudada e todos os casos dele seguem verdes.
- Não devolvi nada que a V2 já faz melhor: mantive o prefixo `*Nome:*\n`, o `firstName` a partir de `name`, a chave `chat_signature_enabled` e a assinatura desligada quando o nome não carregou.
