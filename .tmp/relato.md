Especialista: iris

## O que mudou e por quê
- src/components/gamification/TrainingMiniGames.tsx: tirei o selo "N XP" do cartão e o "Você ganhou N XP" do toast; o toast agora fala só do placar/recorde e o recorde pessoal continua no cartão (troféu). A leitura e a escrita de `miniGameHighScores` agora são protegidas: `getItem`/`JSON.parse` em try/catch com validação de forma (só aceita objeto de números finitos e não negativos das chaves conhecidas) e `setItem` em try/catch — armazenamento corrompido, bloqueado ou cota estourada deixam o widget jogável em vez de derrubar o dashboard ("Não aplicável ao cliente").
- src/components/gamification/miniGamesData.ts: removi o campo `xpReward` do tipo `Game` e das 4 entradas (os mini-games não creditam XP; o motivo está em comentário no arquivo).
- src/components/gamification/MiniGameDialogs.tsx: `onComplete` passou a receber só `score` (removi o 2º argumento de XP nas 3 partidas), eliminando o encanamento morto da promessa de XP.
- src/components/gamification/__tests__/TrainingMiniGames.storage.test.tsx: teste novo que monta a TELA REAL (`TrainingMiniGames`, a mesma do dashboard) e prova: nenhum "XP" em cartão/toast, JSON corrompido, forma inválida, `getItem` lançando e `setItem` lançando não quebram, e o recorde válido persiste/atualiza.

## Prova
- vermelho antes (`npx vitest run src/components/gamification/__tests__/TrainingMiniGames.storage.test.tsx` com o código da base via `git show HEAD:...`): `Tests 5 failed | 1 passed (6)` — ex.: `expected 'Você ganhou undefined XP e bateu seu recorde!' to match /Novo recorde/`.
- verde depois (`npx vitest run src/components/gamification/__tests__`): `Test Files 4 passed (4); Tests 15 passed (15)` — inclui o teste novo (6) e os existentes de gamification.

## O que NÃO fiz e por quê
- Não toquei em `DashboardWidgetRenderer.tsx` (fora dos arquivos do cartão): ele já renderiza `<TrainingMiniGames />` sem passar `onXPEarned`, então nada muda ali.
- Não criei crédito de XP, rota ou Edge Function de XP: PB-18/D4 é trilha de banco, não da tela.
