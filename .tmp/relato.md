Especialista: iris (area-front-componentes)

CONCLUSÃO: concluí — os dois pontos que levavam à rota inexistente `/sentiment-alerts` agora navegam para a view interna `sentiment`. Zero pendências.

## O que mudou e por quê
- src/components/dashboard/aiFeatures.ts — os cartões "Alertas de Sentimento" e "Tendências de Sentimento" carregavam `route: '/sentiment-alerts'`, e `useAIFeatureNavigation` chamava `navigate(rota)`. A rota `/sentiment-alerts` não existe em `src/routes/AppRoutes.tsx` (cai no `path="*"` → NotFound). Passaram a apontar para a view interna que o ViewRouter realmente renderiza: `action: 'sentiment'` (`src/pages/ViewRouter.tsx:56` → `'sentiment': Views.SentimentAlertsDashboard`). O hook agora navega sempre por `navigateToView(feature.action)`; saíram o campo `route` e o `useNavigate`.
- src/components/dashboard/AIQuickAccess.tsx — o botão "Ver todas" de "Análises Recentes" chamava `navigate('/sentiment-alerts')` (mesma rota 404); agora chama `navigateToView('sentiment')`. Removido o `useNavigate`, que só servia para essa rota.
- src/components/dashboard/__tests__/AIQuickAccess.test.tsx — teste que clica em cada cartão de IA e prova que a navegação vai para uma view que existe (fonte: `NavigationService`), e não para uma rota de URL.

## Prova
- vermelho antes: `npx vitest run src/components/dashboard/__tests__/AIQuickAccess.test.tsx` → `Test Files  1 failed (1)`, `Tests  4 failed | 5 passed (9)` (os cartões não apontavam para view válida e `navigateToView` não era chamado em "Alertas de Sentimento", "Tendências de Sentimento" e "Ver todas").
- verde depois: `npx vitest run src/components/dashboard/__tests__/AIQuickAccess.test.tsx` → `Test Files  1 passed (1)`, `Tests  9 passed (9)`.
- vizinhos que consomem a mesma fonte `AI_FEATURES`: `npx vitest run src/components/dashboard/__tests__/AIToolsCard.test.tsx src/components/dashboard/__tests__/DashboardView.test.tsx` → `Test Files  2 passed (2)`, `Tests  9 passed (9)`.

## Escopo
Mudança só de navegação de tela — sem SQL, Edge Function ou banco. A tela real já existe como view interna `sentiment`, então não criei rota nova. O cartão-estatística "Alertas de Sentimento" (que usa `onNavigateTab('sentiment')`) ficou intacto.
