# DASH089B — Contraste de `text-primary`/`text-dash-green` em texto pequeno

- **Estado**: NÃO IMPLEMENTADO (achado novo, 10/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (achado da reverificação de DASH-089)

## Descrição e origem

Reverificando DASH-089 (axe real-de-navegador nas 9 abas do dashboard, claro/escuro, via o
novo `e2e/a11y-dashboard-abas.spec.ts`), dois tokens de cor compartilhados por muitos
componentes não alcançam o contraste AA (4,5:1) em texto pequeno/peso normal:

1. **`text-primary`** (`--primary` em `tokens.css`) — mede 3,94:1 (claro, fundo
   `bg-primary/15`, avatar de iniciais em `src/components/dashboard/overview/DashboardTopBar.tsx`
   via `getAvatarColor`/`src/lib/avatar-colors.ts`) e 3,42–3,61:1 (escuro, texto puro em
   `DemandPrediction.tsx` "N msgs"). Contra fundo preto puro o melhor caso matemático é
   ~4,06:1 — ainda abaixo de 4,5:1. Não é um bug de um componente: é o VALOR do token.
2. **`text-dash-green`** (`--dash-green: 153 90% 42%` em `tokens.css:362`) — mede 2,13:1 no
   tema claro em `DashboardKpiRow.tsx` ("● N% online", `text-2xs font-semibold`). Usado em
   dezenas de lugares (`CsatCard.tsx`, `DashboardKpiCard.tsx`, `SLAMetricsDashboard.tsx`,
   `AgentPerformancePanel.tsx`, `AIQuickAccess.tsx`) como cor de "positivo/sucesso".

## Por que não foi corrigido nesta sessão

Mudar o valor dos tokens `--primary`/`--dash-green` afeta dezenas de componentes fora do
dashboard também (qualquer `text-primary`/`text-dash-green`/`bg-primary`/`bg-dash-green` do
app) — não é diff de 1-3 arquivos de baixo risco, é decisão de design system. Tentar uma
correção pontual só no avatar ou só no status "online" (ex.: opacidade do fundo) não resolve:
testado com `bg-primary/5` a `bg-primary/10`, fecha o tema claro mas nunca o escuro (ver
evidência acima — o teto matemático contra preto puro já é insuficiente).

## Camadas afetadas

UI (design tokens — `src/styles/tokens.css`, `tailwind.config.ts`)

## Raio de impacto

Qualquer tela que usa `text-primary` ou `text-dash-green` em texto pequeno/peso normal,
não só o dashboard — o teste novo (`e2e/a11y-dashboard-abas.spec.ts`) filtra explicitamente
esses dois achados conhecidos para não bloquear CI com um problema de token, mas eles
aparecem documentados no próprio teste (`conhecidos`, com os mesmos dois critérios).

## Dependências

Nenhuma registrada — decisão de produto/design: ajustar o valor HSL dos tokens (mais escuro
no claro, mais claro no escuro — provavelmente precisa de dois valores, `--primary`/
`--primary-dark` ou equivalente via `dark:`) ou aceitar que esses dois usos específicos
fiquem de fora do critério AA.

## Critério de aceite

- `text-primary` e `text-dash-green` em texto normal/pequeno medem ≥4,5:1 nos dois temas,
  OU decisão registrada do dono aceitando a exceção para esses usos específicos.
- Reexecutar `e2e/a11y-dashboard-abas.spec.ts` sem a lista de `conhecidos` e confirmar 0
  violações.
