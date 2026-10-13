Especialista: hugo
PE-75 — chat interno: canais exclusivos por instância, revalidação na reconexão e nome do remetente na notificação

## O que mudou e por quê
- src/hooks/team-chat/useTeamMessages.ts: o canal `team-messages-<conversationId>` ganhou o sufixo exclusivo por instância de `uniqueRealtimeTopic` e passou a revalidar (página da conversa + inbox) na RE-inscrição do canal. Antes o nome fixo era reaproveitado por `supabase.channel(nome)` e, desde a realtime-js 2.101, um `.on()` em canal já inscrito derruba a tela; e uma queda de rede não refazia a página já carregada.
- src/hooks/team-chat/useTeamMessageReactions.ts: mesma correção para `team-reactions-<conversationId>` — sufixo exclusivo e revalidação das reações da conversa corrente na RE-inscrição.
- src/hooks/chat/useTeamChatNotifications.ts: o nome do remetente passou a vir da RPC segura `get_team_profiles()` (SECURITY DEFINER) em vez da leitura direta de `profiles`, barrada pela RLS para o papel de agente — era por isso que o título caía em "Colega". Também passou a tratar o clique da notificação: o service worker entrega `NOTIFICATION_CLICK` com o `data` da notificação e o hook foca a janela e abre o módulo de Chat Interno.
- src/hooks/team-chat/__tests__/useTeamMessages.canal-e-reconexao.test.tsx (novo): prova o sufixo exclusivo do canal `team-messages` e a revalidação só na RE-inscrição, inclusive depois de `CHANNEL_ERROR`.
- src/hooks/team-chat/__tests__/useTeamMessageReactions.canal-e-reconexao.test.tsx (novo): idem para `team-reactions`.
- src/hooks/chat/__tests__/useTeamChatNotifications.nome-e-clique.test.tsx (novo): prova o nome vindo de `get_team_profiles` (com queda para "Colega" no erro, sem ler `profiles`) e o clique da notificação abrindo o Chat Interno.
- src/hooks/team-chat/__tests__/useTeamMessageReactions.test.tsx: mocka `uniqueRealtimeTopic` como identidade para o teste seguir olhando o nome base do canal (não afrouxa comportamento).

## Prova
- vermelho antes: `npx vitest run <3 testes novos>` na base (sem as mudanças dos hooks) → `Test Files 3 failed (3); Tests 8 failed | 1 passed (9)`.
- verde depois: `npx vitest run src/hooks/team-chat src/hooks/chat src/hooks/__tests__/useTeamChatNotifications.global.test.tsx src/components/team-chat` → 75 arquivos, 711 testes, 0 falhas (linha de resumo em FATOS MEDIDOS). Inclui o contrato do módulo (`contratosModulo.test.ts`), que trava o prefixo `team-messages-<conversationId>` / `team-reactions-<conversationId>` no código.
- o teste novo de reconexão chama o hook real e dispara o callback de `subscribe`: prova que a primeira inscrição NÃO revalida e que uma RE-inscrição (inclusive após `CHANNEL_ERROR`) revalida a chave da conversa corrente.

## O que NÃO fiz e por quê
- Selecionar a conversa exata ao clicar: a conversa em foco é estado local da `TeamChatView` (componente), fora da minha área (hooks). O clique abre o módulo de Chat Interno; registrei o resto em comentário no cartão.
- Naming/reconexão de `team-chat-updates` e `team-chat-notifications`: são do PD-76 (t_16d081eb) por divisão explícita do cartão; não dupliquei.
- O prefixo do canal é contrato do módulo (verificado por `contratosModulo.test.ts`), então o sufixo de `uniqueRealtimeTopic` é concatenado ao nome base em vez de envolvê-lo.
