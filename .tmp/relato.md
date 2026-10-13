# fix(leaderboard): leitura com erro mostra aviso e "Tentar de novo", não o vazio

Especialista: worker (geral)

## O que mudou e por quê
- `src/hooks/gamification/useLeaderboard.ts`: o hook passa a expor `error` (mensagem da última leitura que falhou, `null` quando a leitura atual deu certo). O `catch` gravava só no log e a tela recebia `agents: []` — ou seja, "a leitura falhou" chegava ao consumidor idêntico a "o ranking está vazio". O erro só é publicado quando a requisição ainda é a atual (mesma guarda de geração das outras escritas), e `setError(null)` fica depois do descarte por geração, então uma resposta obsoleta nunca limpa nem marca o erro da leitura atual.
- `src/components/leaderboard/Leaderboard.tsx`: a cadeia de estados virou `carregando → erro → conteúdo → vazio`. O ramo de erro tem `role="alert"`, título "Não foi possível carregar o ranking" e botão "Tentar de novo" que chama `handleRefresh` (disabled enquanto `isRefreshing`, com rótulo "Tentando de novo…"). O vazio legítimo ganhou `data-leaderboard-state="empty"` e o erro `data-leaderboard-state="error"`, para o teste distinguir os dois sem depender só do texto.
- `src/components/leaderboard/__tests__/Leaderboard.erro.test.tsx` (novo): monta a TELA real (`Leaderboard` + hook real) contra um cliente Supabase mockado; 3 casos: (1) RPC com erro mostra o alerta + "Tentar de novo" e NÃO mostra o vazio; (2) clicar em "Tentar de novo" refaz a leitura (2 chamadas à RPC) e, dando certo, o alerta some e aparece o vazio legítimo; (3) leitura bem-sucedida e vazia não mostra alerta.

## Prova
- vermelho antes (mesma suíte, com o `setError` do catch removido): `npx vitest run src/components/leaderboard/__tests__/Leaderboard.erro.test.tsx` → `Tests  2 failed | 1 passed (3)`, `TestingLibraryElementError: Unable to find role="alert"` e a tela imprimindo `Nenhum agente no ranking ainda` — era exatamente o defeito do cartão.
- verde depois: `npx vitest run src/components/leaderboard/` → `Test Files  2 passed (2); Tests  6 passed (6)`.
- regressão do hook e do tópico de realtime: `npx vitest run src/hooks/gamification/__tests__/useLeaderboard.test.tsx src/hooks/__tests__/realtimeSharedTopic.test.tsx` → `Test Files  2 passed (2); Tests  22 passed (22)`.
- mudança aditiva na API do hook (só novo campo `error`): os outros consumidores (`DashboardView`, `AgentPerformancePanel`) usam desestruturação parcial e seguem funcionando; os mocks de teste existentes devolvem o hook sem `error`, e não há consumidor que exija o campo.

## O que NÃO fiz e por quê
- Não mexi no botão "Ver ranking completo" nem nos `aria-label` do seletor de período: são o escopo do cartão pai (t_8dc02f54, branch ainda não integrada na base `dia/2026-10-13`), e tocar neles aqui só duplicaria o trabalho e criaria conflito.
- Não mexi no banco: o cartão não pede migration; o erro lido é o que a RPC atual devolve.
- Aviso do fechar (1ª passada) sobre animação: PROCEDE e foi corrigido no commit seguinte — o ícone do botão de erro usa `motion-safe:animate-spin` (o giro só com movimento permitido), em vez de `animate-spin` puro.
