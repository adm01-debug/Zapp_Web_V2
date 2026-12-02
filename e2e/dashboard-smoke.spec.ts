/**
 * E46 — smoke E2E do Dashboard e DASH-094 — E2E das 9 abas por papel.
 *
 * Spec mockada (sessão falsa, app shell mockado, rede real bloqueada): roda no projeto
 * deslogado `chromium`, sem `setup` e sem credencial. Prova, na tela real montada pelo
 * Vite:
 *  - o Dashboard carrega com dados (KPI "Resolvidas Hoje" vem da RPC `dashboard_kpi`);
 *  - admin vê e abre as 9 abas sem seção no fallback do SectionErrorBoundary (conferido depois
 *    que as requisições da aba terminam, no DOM e no `[SectionError]` do console);
 *  - agente vê só Visão Geral, Metas e Satisfação (gating de DashboardView.tsx);
 *  - estado vazio (Relatórios sem nenhum relatório agendado);
 *  - estado de erro (`dashboard_contact_counts` negada → "Tentar de novo" recupera).
 *
 * Fora daqui: RLS real por papel (precisa de login real e usuários agente/supervisor
 * semeados — suíte logada).
 */
import { test, expect, type Page } from '@playwright/test';

import { bloquearRedeReal, json, mockAppShell, type Registro } from './fixtures/mapa-mocks';
import { FAKE_USER_ID, installFakeSession } from './fixtures/talkx-demo';

const ABAS_STAFF = [
  'Visão Geral', 'Analytics', 'Metas', 'Inteligência Artificial', 'Métricas SLA',
  'Equipe', 'Satisfação', 'Sentimento', 'Relatórios',
];
const ABAS_AGENTE = ['Visão Geral', 'Metas', 'Satisfação'];
const ABAS_SO_STAFF = ABAS_STAFF.filter((aba) => !ABAS_AGENTE.includes(aba));

/** Formato de `DashboardKpiRpcResult` (src/hooks/dashboard/useDashboardKpi.ts): objeto, não array. */
const KPI = {
  resolvedToday: 37,
  resolvedYesterday: 12,
  resolvedHourly8: [1, 2, 3, 4, 5, 6, 7, 9],
  avgResponseToday: 95,
  avgResponseYesterday: 120,
  p90ResponseToday: 300,
  responseHourly8: [90, 100, 80, 95, 110, 70, 85, 95],
  slaBreachedToday: 1,
  answeredTodayCount: 10,
  answeredYesterdayCount: 9,
};
const CONTAGENS = { total: 42, open: 7, pending: 3, myActive: 2, queues: [] };

type Contexto = {
  registro: Registro;
  errosPagina: string[];
  /** `[SectionError]` do SectionErrorBoundary: com React 19 o erro capturado não vira `pageerror`. */
  errosSecao: string[];
  contagensFalham: { valor: boolean };
  rede: { pendentes: number; ultimaAtividade: number };
};

async function prepararDashboard(page: Page, role: 'admin' | 'agent', contagensFalham = false): Promise<Contexto> {
  const registro: Registro = { writesApp: [], mapbox: [], redeBarrada: [] };
  const ctx: Contexto = {
    registro,
    errosPagina: [],
    errosSecao: [],
    contagensFalham: { valor: contagensFalham },
    rede: { pendentes: 0, ultimaAtividade: Date.now() },
  };
  page.on('pageerror', (erro) => ctx.errosPagina.push(erro.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('[SectionError]')) ctx.errosSecao.push(msg.text());
  });
  // Contador de requisições em voo: `abrirAba` só confere o fallback depois que as queries
  // (e os chunks lazy) da aba responderam, senão a checagem passa com as seções ainda em loading.
  const marcar = (delta: number) => {
    ctx.rede.pendentes += delta;
    ctx.rede.ultimaAtividade = Date.now();
  };
  page.on('request', () => marcar(1));
  page.on('requestfinished', () => marcar(-1));
  page.on('requestfailed', () => marcar(-1));

  await bloquearRedeReal(page, registro);
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await mockAppShell(page, registro, { role });
  // Rotas do Dashboard DEPOIS do mockAppShell: a última registrada vence o catch-all rpc → null.
  await page.route(/\/rest\/v1\/rpc\/dashboard_kpi/, (route) => json(route, KPI));
  await page.route(/\/rest\/v1\/rpc\/dashboard_hourly_volume/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/rpc\/dashboard_contact_counts/, (route) =>
    ctx.contagensFalham.valor
      ? json(route, { code: '42501', message: 'permission denied for function dashboard_contact_counts' }, 403)
      : json(route, CONTAGENS));
  await page.route(/\/rest\/v1\/conversation_events/, (route) => json(route, []));
  // Contadores e séries de cards (mensagens/contatos) que o mockAppShell deixa para cada spec:
  // leitura vazia (contagem 0 no `Content-Range`), escrita barrada.
  await page.route(/\/rest\/v1\/(contacts|messages)(\?|$)/, (route) => {
    const metodo = route.request().method();
    if (metodo !== 'GET' && metodo !== 'HEAD') return json(route, { message: 'blocked' }, 403);
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0' }, body: '[]' });
  });
  await installFakeSession(page);
  // O OnboardingChecklist flutua sobre o canto direito do dashboard (AppShell.tsx, `absolute
  // top-4 right-4 z-20`) e intercepta o clique nas abas da direita (Satisfação…). Dispensado
  // pela mesma chave que o botão "dispensar" grava (useOnboardingChecklist.ts).
  await page.addInitScript((id) => {
    localStorage.setItem(`checklist_dismissed_${id}`, 'true');
  }, FAKE_USER_ID);
  return ctx;
}

// Servidor frio: o watchdog de boot (8s) pode mostrar a tela de falha antes do Vite terminar
// a primeira compilação; com o servidor quente, um reload monta o app (mesmo padrão de
// e2e/a11y-tarefas-dashboard.spec.ts).
async function gotoPronto(page: Page, alvo: string): Promise<void> {
  await page.goto('/?view=dashboard');
  const falhaBoot = page.getByRole('heading', { name: /Falha ao inicializar/i });
  if (await falhaBoot.isVisible().catch(() => false)) {
    await page.reload();
  }
  await expect(page.getByTestId(alvo)).toBeVisible({ timeout: 60_000 });
}

/** Espera a rede ficar parada por `quietoMs` (nenhuma requisição em voo nesse intervalo). */
async function esperarRedeQuieta(ctx: Contexto, quietoMs = 500): Promise<void> {
  await expect
    .poll(() => ctx.rede.pendentes === 0 && Date.now() - ctx.rede.ultimaAtividade >= quietoMs, {
      message: 'requisições da aba não terminaram',
      timeout: 15_000,
    })
    .toBe(true);
}

/**
 * Clica na aba e confere: selecionada, painel visível e — depois que as queries da aba
 * responderam — nenhuma seção no fallback do SectionErrorBoundary nem `[SectionError]` no console.
 */
async function abrirAba(page: Page, ctx: Contexto, nome: string): Promise<void> {
  const aba = page.getByTestId('dash-tabs').getByRole('tab', { name: nome, exact: true });
  await aba.click();
  await expect(aba).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toBeVisible();
  await esperarRedeQuieta(ctx);
  await expect(page.getByText(/^Erro em "/)).toHaveCount(0);
  expect(ctx.errosSecao, `seção caiu no fallback na aba ${nome}`).toEqual([]);
}

function semFalhas(ctx: Contexto): void {
  expect(ctx.errosPagina, 'erro não tratado na página').toEqual([]);
  expect(ctx.errosSecao, 'seção caiu no fallback do SectionErrorBoundary').toEqual([]);
  expect(ctx.registro.redeBarrada, 'requisição sem mock escapou para a rede real').toEqual([]);
}

test.describe('Dashboard — smoke e abas por papel (E46 / DASH-094)', () => {
  // Boot da shell mockada + espera de 60s do servidor frio: mesmo orçamento do spec a11y.
  test.setTimeout(90_000);

  test('admin: carrega com dados do KPI e percorre as 9 abas', async ({ page }) => {
    const ctx = await prepararDashboard(page, 'admin');
    await gotoPronto(page, 'dash-kpis');

    await expect(page.getByTestId('dash-header')).toBeVisible();
    await expect(page.getByTestId('dash-kpis')).toContainText('Resolvidas Hoje');
    await expect(page.getByTestId('dash-kpis')).toContainText(String(KPI.resolvedToday), { timeout: 15_000 });

    const abas = page.getByTestId('dash-tabs').getByRole('tab');
    await expect(abas).toHaveText(ABAS_STAFF);

    for (const nome of [...ABAS_STAFF.slice(1), ABAS_STAFF[0]]) {
      await abrirAba(page, ctx, nome);
    }
    await expect(page.getByTestId('dash-kpis')).toBeVisible();
    semFalhas(ctx);
  });

  test('agente: só Visão Geral, Metas e Satisfação, todas abrem', async ({ page }) => {
    const ctx = await prepararDashboard(page, 'agent');
    await gotoPronto(page, 'dash-kpis');

    // Rótulos pessoais do KPI confirmam que a tela montou no papel de agente.
    await expect(page.getByTestId('dash-kpis')).toContainText('Minhas Resolvidas Hoje');

    const abas = page.getByTestId('dash-tabs').getByRole('tab');
    await expect(abas).toHaveText(ABAS_AGENTE);
    for (const nome of ABAS_SO_STAFF) {
      await expect(page.getByRole('tab', { name: nome, exact: true })).toHaveCount(0);
    }

    for (const nome of [...ABAS_AGENTE.slice(1), ABAS_AGENTE[0]]) {
      await abrirAba(page, ctx, nome);
    }
    semFalhas(ctx);
  });

  test('estado vazio: Relatórios sem relatório agendado', async ({ page }) => {
    const ctx = await prepararDashboard(page, 'admin');
    await gotoPronto(page, 'dash-tabs');

    await abrirAba(page, ctx, 'Relatórios');
    await expect(page.getByText('Nenhum relatório agendado ainda')).toBeVisible({ timeout: 15_000 });
    semFalhas(ctx);
  });

  test('estado de erro: contagens negadas mostram dash-error e "Tentar de novo" recupera', async ({ page }) => {
    const ctx = await prepararDashboard(page, 'admin', true);
    await gotoPronto(page, 'dash-error');

    await expect(page.getByText('Não foi possível carregar os dados do dashboard agora.')).toBeVisible();
    await expect(page.getByTestId('dash-kpis')).toHaveCount(0);

    ctx.contagensFalham.valor = false;
    await page.getByTestId('dash-error').getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByTestId('dash-kpis')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('dash-error')).toHaveCount(0);
    semFalhas(ctx);
  });
});
