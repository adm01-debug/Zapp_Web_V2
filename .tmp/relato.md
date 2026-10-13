Especialista: iris (area-front-componentes)

## O que mudou e por quê
- src/components/dashboard/aiFeatures.ts — os cartões "Alertas de Sentimento" e "Tendências de Sentimento" carregavam `route: '/sentiment-alerts'`, e `useAIFeatureNavigation` chamava `navigate(rota)`. A rota `/sentiment-alerts` NÃO existe em `src/routes/AppRoutes.tsx` (cai no `path="*"` → NotFound). Passaram a apontar para a view interna que o ViewRouter realmente renderiza: `action: 'sentiment'` (`src/pages/ViewRouter.tsx:56` → `'sentiment': Views.SentimentAlertsDashboard`). O hook agora navega sempre por `navigateToView(feature.action)`; saíram o campo `route` e o `useNavigate`.
- src/components/dashboard/AIQuickAccess.tsx — o botão "Ver todas" de "Análises Recentes" chamava `navigate('/sentiment-alerts')` (mesma rota 404); agora chama `navigateToView('sentiment')`. Removido o `useNavigate`, que só servia para essa rota.
- src/components/dashboard/__tests__/AIQuickAccess.test.tsx — teste que clica em cada cartão de IA e prova que a navegação vai para uma view que existe (a fonte é `NavigationService`), nunca para uma rota de URL.

## Prova
- vermelho antes: `npx vitest run src/components/dashboard/__tests__/AIQuickAccess.test.tsx` → `Tests  4 failed | 5 passed (9)` (as novas asserções: cartão sem view válida e `navigateToView` não chamado em "Alertas de Sentimento", "Tendências de Sentimento" e "Ver todas").
- verde depois: `npx vitest run src/components/dashboard/__tests__/AIQuickAccess.test.tsx` → `Test Files  1 passed (1)` / `Tests  9 passed (9)`.
- sem regressão nos vizinhos que consomem a mesma fonte `AI_FEATURES`: `npx vitest run src/components/dashboard/__tests__/AIToolsCard.test.tsx src/components/dashboard/__tests__/DashboardView.test.tsx` → `Test Files  2 passed (2)` / `Tests  9 passed (9)`.

## O que NÃO fiz e por quê
- Não criei a rota `/sentiment-alerts`: a tela real já existe como view interna `sentiment`. Criar rota nova seria regra a mais.
- Sem SQL, Edge Function ou banco: é mudança de navegação de tela.
- O cartão-estatística "Alertas de Sentimento" (que usa `onNavigateTab('sentiment')`) ficou intacto; só os pontos que apontavam para a rota inexistente mudaram.
