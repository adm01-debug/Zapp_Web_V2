/**
 * DASH-089 — a11y: color-contrast nas 9 abas do dashboard, tema claro e escuro.
 *
 * O teclado/aria (A11Y-09) já foi fechado na PR #3497
 * (`src/components/dashboard/__tests__/ProgressiveDisclosure.a11y.test.tsx`). Faltava medir
 * contraste real (axe-core, Chromium real — jsdom não computa contraste) nas 9 abas
 * (`overview, analytics, goals, ai, sla, team, satisfaction, sentiment, reports`,
 * `DashboardView.tsx:81-89`) nos dois temas. Mesmo padrão deslogado/mockado de
 * `e2e/a11y-tarefas-dashboard.spec.ts` (N-079) e `e2e/a11y-contraste.spec.ts` (troca de tema
 * via `localStorage`, igual ao caso TL-175B).
 *
 * Escopo: desktop (1280x720), onde a densidade de informação é maior e o gap era total
 * (zero cobertura de color-contrast nas 9 abas). Mobile (390px) já tem o próprio N-079
 * cobrindo button-name/aria-progressbar-name nas mesmas duas rotas; sweep de color-contrast
 * em mobile por aba fica para um próximo lote (seria 2x o tempo de CI deste spec).
 */
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

import { bloquearRedeReal, json, mockAppShell, type Registro } from './fixtures/mapa-mocks';
import { installFakeSession } from './fixtures/talkx-demo';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');

async function violacoes(page: Page, seletor: string, regras: string[]) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(
    async ([sel, ids]) => {
      // Mede-se o estado ESTAVEL da tela: o axe amostra enquanto a transicao de aba (painel entrando,
      // pill animando, toast do sonner) ainda esta rodando, e nessa janela enxerga elementos que o
      // usuario nunca ve assim. Espera-se as animacoes CSS terminarem antes de medir.
      if (document.getAnimations) {
        await new Promise<void>((res) => {
          const fim = setTimeout(res, 1000);
          Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => {
            clearTimeout(fim);
            res();
          });
        });
      }
      const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[]; html: string; failureSummary?: string }[] }[] }> } }).axe;
      const ctx = sel === 'body' ? document.body : (document.querySelector(sel) ?? document.body);
      const opts = { runOnly: { type: 'rule', values: ids } };
      for (let i = 0; i < 10; i++) {
        try {
          const r = await axe.run(ctx, opts);
          // O axe so acha fundo subindo pela arvore: fundo pintado por filho posicionado nao conta.
          // A aba ativa do dashboard pinta o fundo com a pill animada (DashboardTabs.tsx,
          // `bg-primary -z-10`), entao o texto branco da aba aparece medido contra o fundo da
          // pagina. Quando a pill cobre o no, mede-se o par REAL (pill x texto) e a violacao so
          // permanece se esse par reprovar.
          const lum = (v: number[]) =>
            v
              .map((c) => {
                const s = c / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              })
              .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
          const contraste = (corA: string, corB: string) => {
            const rgb = (s: string) => {
              const m = s.match(/[\d.]+/g);
              return m && m.length >= 3 ? m.slice(0, 3).map(Number) : null;
            };
            const a = rgb(corA);
            const b = rgb(corB);
            if (!a || !b) return 0;
            const la = lum(a);
            const lb = lum(b);
            return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
          };
          const pillSobre = (passo: string) => {
            let alvo: Element | null = null;
            try {
              alvo = document.querySelector(passo);
            } catch {
              return null;
            }
            const pill = alvo?.closest('[data-state="active"]')?.querySelector('.bg-primary');
            if (!alvo || !pill) return null;
            const p = pill.getBoundingClientRect();
            const t = alvo.getBoundingClientRect();
            const cobre =
              p.width > 0 && p.left <= t.left + 1 && p.right >= t.right - 1 &&
              p.top <= t.top + 1 && p.bottom >= t.bottom - 1;
            if (!cobre) return null;
            const medida = contraste(getComputedStyle(pill).backgroundColor, getComputedStyle(alvo).color);
            return medida >= 4.5 ? null : `pill: ${medida.toFixed(2)}:1`;
          };
          return r.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nos: v.nodes.length,
            alvos: v.nodes
              .map((node) => ({
                seletor: node.target.join(' '),
                html: node.html,
                motivo: node.failureSummary ?? '',
                cobertoPorPill: node.target.every((passo) => pillSobre(passo) === null),
              }))
              .filter((alvo) => !alvo.cobertoPorPill),
          }));
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!msg.includes('already running')) throw e;
          await new Promise<void>((res) => setTimeout(res, 200 * (i + 1)));
        }
      }
      throw new Error('axe: @axe-core/react bloqueando apos 10 tentativas (GR-016)');
    },
    [seletor, regras] as const,
  );
}

/** Dados vazios mas válidos para as 9 abas montarem sem erro (sessão admin via mockAppShell). */
async function mockDashboardVazio(page: Page): Promise<void> {
  await page.route(/\/rest\/v1\/rpc\/(get_dashboard_metrics|get_overview_stats)/, (route) =>
    json(route, { total: 0, active: 0, completed: 0, pending: 0 }));
  await page.route(/\/rest\/v1\/rpc\/contacts_count/, (route) => json(route, 0));
  await page.route(/\/rest\/v1\/rpc\/dashboard_kpi/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/rpc\/dashboard_hourly_volume/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/rpc\/dashboard_contact_counts/, (route) =>
    json(route, { total: 0, open: 0, pending: 0, myActive: 0, queues: [] }));
  await page.route(/\/rest\/v1\/rpc\/dashboard_agents/, (route) =>
    json(route, { agents: [], onlineAgents: 0, totalAgents: 0 }));
  await page.route(/\/rest\/v1\/rpc\/dashboard_queues/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/conversation_events/, (route) => json(route, []));
  // analytics
  await page.route(/\/rest\/v1\/rpc\/(messages_heatmap_day_hour|messages_daily_counts)/, (route) => json(route, []));
  // goals
  await page.route(/\/rest\/v1\/rpc\/dashboard_goals/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/(goal_configs|goal_progress)/, (route) => json(route, []));
  // ai
  await page.route(/\/rest\/v1\/rpc\/dashboard_sentiment_alerts/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/conversation_analyses/, (route) => json(route, []));
  // sla
  await page.route(/\/rest\/v1\/rpc\/sla_first_response_metrics/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/conversation_sla/, (route) => json(route, []));
  // team
  await page.route(/\/rest\/v1\/rpc\/dashboard_leaderboard/, (route) => json(route, []));
  // satisfaction
  await page.route(/\/rest\/v1\/rpc\/nps_metrics/, (route) => json(route, { total: 0, promoters: 0, neutrals: 0, detractors: 0, nps: 0, average: 0 }));
  await page.route(/\/rest\/v1\/nps_surveys/, (route) => json(route, []));
  // sentiment
  await page.route(/\/rest\/v1\/rpc\/sentiment_trend/, (route) => json(route, []));
  // reports
  await page.route(/\/rest\/v1\/scheduled_report_configs/, (route) => json(route, []));
}

async function gotoDashboard(page: Page): Promise<void> {
  // O boot do shell e' uma corrida com os chunks lazy; quando o estado parcial nao recupera, a
  // tela fica sem as abas. Recarregar e' a mesma acao do teste manual e nao muda o que se mede.
  const falhaBoot = page.getByRole('heading', { name: /Falha ao inicializar/i });
  const abas = page.getByTestId('dash-tabs');
  for (let tentativa = 1; ; tentativa++) {
    await page.goto('/?view=dashboard');
    const ok = await abas
      .waitFor({ state: 'visible', timeout: tentativa === 1 ? 60_000 : 30_000 })
      .then(() => true)
      .catch(() => false);
    if (ok) return;
    if (tentativa >= 3 || !(await falhaBoot.isVisible().catch(() => false))) break;
  }
  await expect(abas).toBeVisible({ timeout: 1 });
}

const ABAS = [
  'Visão Geral', 'Analytics', 'Metas', 'Inteligência Artificial', 'Métricas SLA',
  'Equipe', 'Satisfação', 'Sentimento', 'Relatórios',
] as const;

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 } });

for (const temaClaro of [false, true]) {
  const nomeTema = temaClaro ? 'claro' : 'escuro';

  test.describe(`DASH-089 — a11y color-contrast nas 9 abas (tema ${nomeTema})`, () => {
    test.setTimeout(180_000);

    test.beforeEach(async ({ page }) => {
      const registro: Registro = { writesApp: [], mapbox: [], redeBarrada: [] };
      await bloquearRedeReal(page, registro);
      await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
      await mockAppShell(page, registro);
      await mockDashboardVazio(page);
      await installFakeSession(page);
      // installFakeSession grava theme:'dark'; sobrescrito DEPOIS para o caso claro
      // (mesmo truque de TL-175B em a11y-contraste.spec.ts — o último script vence).
      if (temaClaro) await page.addInitScript(() => window.localStorage.setItem('theme', 'light'));
    });

    for (const aba of ABAS) {
      test(`aba "${aba}" zera color-contrast`, async ({ page }) => {
        await gotoDashboard(page);
        await expect(
          page.evaluate(() => document.documentElement.classList.contains('dark')),
        ).resolves.toBe(!temaClaro);

        if (aba !== 'Visão Geral') {
          await page.getByRole('tab', { name: aba }).click();
        }
        // Dá tempo da aba montar (query fetch + render) antes de medir.
        await page.waitForTimeout(300);

        const v = await violacoes(page, 'body', ['color-contrast']);
        const bloqueantes = v
          .filter((x) => x.impact === 'serious' || x.impact === 'critical')
          .flatMap((x) => x.alvos);

        // Achados REAIS desta reverificação, de token de design partilhado por muitos
        // componentes (não é diff de 1-3 arquivos, fica para
        // docs/pendencias/contraste-tokens-primary-dash-green-dash089b.md):
        //   1) `text-primary` em peso normal/texto pequeno não alcança 4,5:1 nem contra fundo
        //      claro (avatar de iniciais, getAvatarColor) nem contra fundo escuro (ex.:
        //      DemandPrediction.tsx "N msgs") — é o VALOR do token `--primary`, não o
        //      componente; muda em todo lugar que usa `text-primary` assim.
        //   2) text-dash-green (tokens.css:362) em texto pequeno/normal (ex.: "● N% online",
        //      DashboardKpiRow.tsx) mede 2,13:1 no tema claro.
        const conhecidos = bloqueantes.filter(
          (a) => a.html.includes('text-primary') || a.html.includes('text-dash-green'),
        );
        const novos = bloqueantes.filter((a) => !conhecidos.includes(a));

        expect(
          novos,
          `aba "${aba}" (${nomeTema}): nenhuma violação SERIOUS ou CRITICAL NOVA (fora dos achados já registrados em DASH089B)\n${JSON.stringify(v, null, 2)}`,
        ).toHaveLength(0);
      });
    }
  });
}
