Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/hooks/gamification/mutations.ts (removido): era o único ponto do cliente que chamava as RPCs de escrita de gamificação (`add_agent_xp`, `grant_agent_achievement`, `update_agent_streak`, `increment_agent_messages`, `increment_agent_resolutions`). Depois da revogação de EXECUTE essas chamadas só dariam erro 42501; antes dela, permitiam ao agente logado inflar o próprio XP. Quem alimenta esses dados é o gatilho SECURITY DEFINER do servidor.
- src/hooks/gamification/__tests__/mutations.test.tsx (removido): testava exatamente as mutações que o cartão manda remover; foi trocado por um teste de contrato negativo (abaixo), não por enfraquecimento.
- src/hooks/gamification/useAgentGamification.ts: parou de importar e de espalhar as mutações; passou a devolver só leitura (stats, achievements, isLoading, isError, error, profileId).
- src/hooks/gamification/index.ts: parou de reexportar `./mutations`.
- src/components/gamification/GamificationProvider.tsx (removido): único consumidor das funções de escrita e nunca era montado em tela alguma; sem as mutações, todo o caminho de escrita saiu junto.
- src/components/gamification/DemoAchievements.tsx: passou a ler direto de `useAgentGamification` e perdeu os botões de demonstração que só disparavam escrita; o widget de conquistas continua (resumo de stats + "Ver Conquistas" → AchievementsPanel).
- src/hooks/gamification/__tests__/gamificacaoSemEscritaNoCliente.test.ts (novo): contrato que varre `src/` e falha se qualquer arquivo de produção citar uma RPC de escrita de gamificação, ou se `mutations.ts` / `GamificationProvider.tsx` voltarem a existir. `src/integrations/supabase/types.ts` (gerado) e arquivos de teste são ignorados de propósito.
- Banda do pai: o cartão pai não estava integrado no dia; trouxe a faixa com `git cherry-pick -x` de 15101aa5f (migration que revoga o EXECUTE) e 0eba2d9cd (relato).

## Prova
- vermelho antes: `git grep -n -E "add_agent_xp|grant_agent_achievement|update_agent_streak|increment_agent_messages|increment_agent_resolutions" 96dd72dc5 -- src` → cita `src/hooks/gamification/mutations.ts` e `.../mutations.test.tsx` (o contrato novo falharia neles).
- verde depois: `npx vitest run src/hooks/gamification/__tests__/gamificacaoSemEscritaNoCliente.test.ts src/hooks/__tests__/useAgentGamification.test.tsx` → `Test Files 2 passed (2); Tests 8 passed (8)`.
- hook não expõe escrita: `src/hooks/__tests__/useAgentGamification.test.tsx` → o novo caso verifica que `result.current` não tem `addXp`, `grantAchievement`, `updateStreak`, `incrementMessages`, `incrementResolutions` (passou).
- sem regressão na tela: `npx vitest run src/components/dashboard/__tests__/DashboardView.test.tsx src/components/dashboard/__tests__/DashboardView.section-error.test.tsx src/hooks/gamification/__tests__/useLeaderboard.test.tsx` → `Test Files 3 passed (3); Tests 24 passed (24)`.
- tipos e lint: `npx tsc -b --force` → sem erro fora de node_modules; `npx eslint src/hooks/gamification src/components/gamification/DemoAchievements.tsx src/hooks/__tests__/useAgentGamification.test.tsx` → rc 0.

## O que NÃO fiz e por quê
- Não toquei nas telas de leitura War Room, Equipe e Conquistas: elas usam o hook só para ler e continuam iguais; a única alteração visual foi tirar do widget de conquistas os botões de demo, que só existiam para disparar escrita.
- Não alterei o `.order('earned_at').limit(20)` do `achievementsQuery` (já existia; fora do título).

## Avisos do juiz automático (respondidos)
- Teste existente removido (`src/hooks/gamification/__tests__/mutations.test.tsx`): o cartão manda remover as mutações de cliente, e esse arquivo era o teste dessas mutações; foi removido junto com o código, como o cartão pede. A cobertura não caiu: entrou `src/hooks/gamification/__tests__/gamificacaoSemEscritaNoCliente.test.ts` (contrato que barra a volta da escrita) e um caso negativo em `src/hooks/__tests__/useAgentGamification.test.tsx`.
- Arquivos além da lista literal: `src/components/gamification/GamificationProvider.tsx` e `src/components/gamification/DemoAchievements.tsx` são consumidores diretos do símbolo removido (o provider só existia para chamar as mutações e não era montado em tela alguma; o widget de conquistas usava o provider) — sem tratá-los o projeto não compila. `src/hooks/gamification/index.ts` e `src/hooks/gamification/useAgentGamification.ts` são o próprio ponto da remoção (barrel e hook) e o teste `src/hooks/__tests__/useAgentGamification.test.tsx` é o teste desse hook. A migration `supabase/migrations/20261012233536_gamification_revoke_client_rpcs.sql` veio do cartão pai via `git cherry-pick -x`, como manda a seção DEPENDÊNCIA.

Concluí.
