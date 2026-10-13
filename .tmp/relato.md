Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- Trouxe, por cherry-pick, o commit c96cf82f97 (branch v2/sl-082-fix-busca-conversa-termo-2610101450eab5): é a correção do defeito do cartão — "prende erro e resultado da busca a conversa e termo" na busca do chat interno (SL-082).
- src/components/team-chat/useTeamChatPanel.ts: `serverSearch` e `serverSearchError` passam a guardar `{ conversationId, term }`; `serverSearchMatches`/`searchError` só valem quando conversa E termo batem; `isSearching` cobre o pendente da conversa atual; `filteredMessages` só devolve resultados quando a busca da conversa atual respondeu.
- src/components/team-chat/TeamChatPanel.tsx: único conflito do cherry-pick resolvido preservando as DUAS pontas — o `aria-label="Fechar busca"` que já estava na ponta do dia e a condição `!s.isSearching && !s.searchError` do contador de resultados, trazida pelo commit. Os spinners seguem `motion-safe:animate-spin` e o aviso de falha segue em `role="alert"` (conferido no fonte).
- src/components/team-chat/__tests__/team-chat-exhaustive-audit.test.ts: o audit estático ainda cobrava o filtro client-side (`debouncedSearchQuery.toLowerCase()` / `messages.filter(...)`) que a busca server-side do commit substituiu; a asserção passou a cobrar a RPC `search_team_messages` / `p_query: searchTerm`. Sem isso o audit ficava vermelho por causa do próprio commit trazido.

## Prova
- vermelho antes (com a checagem de conversa removida de `serverSearchMatches`/`searchError`): `npx vitest run src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx` -> `Tests  2 failed | 5 passed (7)` (falham os dois testes de troca de conversa).
- verde depois (código do commit): mesmo comando -> `Test Files  1 passed (1); Tests  7 passed (7)`.
- testes focados: `npx vitest run src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx src/components/team-chat/__tests__/TeamChatPanel.wiring.test.tsx src/components/team-chat/__tests__/team-chat-exhaustive-audit.test.ts` -> `Test Files  3 passed (3); Tests  136 passed (136)`.
- módulo inteiro: `npx vitest run src/components/team-chat/__tests__/` -> `Test Files  14 passed (14); Tests  210 passed (210)`.
- typecheck dos arquivos-fonte alterados: `npx tsc -p .tmp/tsconfig.check.json` -> 0 erros em useTeamChatPanel.ts e TeamChatPanel.tsx (o único erro da saída, `src/lib/logger.ts(4,27) ImportMeta.env`, é artefato do include reduzido do tsconfig temporário, que não carrega os types `vite/client` — não é do diff).

## FAIXA DO PAI
FAIXA DO PAI: commit c96cf82f97 (branch v2/sl-082-fix-busca-conversa-termo-2610101450eab5) — trazido por cherry-pick, NÃO é deste cartão. Ele é 3 arquivos: TeamChatPanel.tsx, useTeamChatPanel.ts e __tests__/useTeamChatPanel.search.test.tsx. As asserções do "O que mudou" que descrevem o RPC/estado keyed são desse commit; o deste cartão é o cherry-pick, a resolução do conflito e o ajuste do audit.

## Ponto do revisor ([refazer 1])
- Ponto 2: resolvido — o erro e o resultado da busca não são mais guardados só pelo termo. `serverSearchError` e `serverSearch` guardam `{ conversationId, term }`, e `searchError`/`serverSearchMatches` só valem quando conversa E termo batem, com `isSearching` cobrindo a busca pendente da conversa atual. Provam: `useTeamChatPanel.search.test.tsx` -> "a mesma busca que falhou não deixa o aviso na tela quando o servidor responde" (RPC de convB pendente) e "resultado da conversa anterior não vaza para a conversa nova enquanto a busca dela está pendente".

## O que NÃO fiz e por quê
- Não trouxe o commit e28df2d9c: ele altera só `src/components/team-chat/__tests__/TeamChatPanel.settings-wiring.test.tsx`, arquivo que não existe na ponta `dia/2026-10-13` nem no estado final da própria linhagem SL-082 (existe em e28df2d9c, removido antes de c96cf82f97). Sem o arquivo, o cherry-pick não tem onde aplicar; os spinners do painel seguem `motion-safe:animate-spin` e o aviso de falha segue na tela, conferidos no fonte.
- Os caminhos citados no cartão como `src/hooks/useTeamChatPanel.ts` e `src/components/chat/TeamChatPanel.tsx` não existem mais: os arquivos moram em `src/components/team-chat/`. Toquei os caminhos reais (mesmos arquivos, movidos) + o audit de `src/components/team-chat/__tests__/`, que é o único arquivo fora do que o cartão lista em caminho antigo.
- zapp-verify . --rapido: rodei 3 vezes (2 aqui e a 1ª sem o nodo/typescript instalado); todas foram mortas pelo OOM do host (`Killed`, exit 137) no passo `tipos`, com `load average` ~55 e 90+ processos `zapp-verify` de outros agentes na máquina, memória livre < 1 GiB. Não é falha do diff (o typecheck dos arquivos alterados acima dá 0 erros); o fechar roda a verificação de novo.
