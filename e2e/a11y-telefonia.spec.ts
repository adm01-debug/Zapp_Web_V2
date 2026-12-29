/**
 * T84 — a11y: contraste e nome acessível na tela OCIOSA de Telefonia.
 *
 * Mesmo padrão deslogado/mockado de `e2e/a11y-contraste.spec.ts` e `e2e/telefonia.spec.ts`
 * (sessão FALSA, backend mockado, SIP sem provedor via 503). Mede só a tela OCIOSA (KPIs,
 * toolbar, teclado do painel de nova ligação e histórico populado) — a tela de CHAMADA ATIVA
 * depende do motor SIP real (SIP.js/WebSocket) e não tem hoje nenhum hook de teste para forçar
 * esse estado no navegador real; medir axe nela é um gap aberto, fora do escopo deste arquivo.
 */
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { bloquearRedeReal, json, mockAppShell, querObjetoUnico, type Registro } from './fixtures/mapa-mocks';
import { installFakeSession, FAKE_USER_ID } from './fixtures/talkx-demo';
import { filtrarViolacoesBloqueantes } from './support/a11y-impactos';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');

async function violacoes(page: Page, seletor: string, regras: string[]) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(
    async ([sel, ids]) => {
      const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[]; html: string; failureSummary?: string }[] }[] }> } }).axe;
      const ctx = sel === 'body' ? document.body : (document.querySelector(sel) ?? document.body);
      const opts = { runOnly: { type: 'rule', values: ids } };
      for (let i = 0; i < 10; i++) {
        try {
          const r = await axe.run(ctx, opts);
          return r.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nos: v.nodes.length,
            alvos: v.nodes.map((node) => ({
              seletor: node.target.join(' '),
              html: node.html,
              motivo: node.failureSummary ?? '',
            })),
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

const NOW = '2026-10-02T12:00:00.000Z';
const CONTACT_ID = '04dff4dc-c6b1-4283-ac22-bd8639804759';

const CONTATO_E2E = {
  id: CONTACT_ID, name: '[E2E] Contato de teste - nao apagar', nickname: null,
  phone: '5511999999999', email: null, avatar_url: null, company: null, job_title: null,
  contact_type: 'individual', conversation_status: 'open', conversation_status_changed_at: NOW,
  assigned_to: FAKE_USER_ID, queue_id: null, tags: [], notes: null, created_at: NOW,
  updated_at: NOW, deleted_at: null, is_lid_legacy: false, channel_type: 'whatsapp',
  channel_connection_id: null, whatsapp_connection_id: null, lead_origin: null, lead_score: null,
  risk_score: null, ai_priority: null, ai_projection_analysis_id: null,
  ai_projection_updated_at: null, avatar_fetch_attempted_at: null, consent_status: null,
  group_category: null, address: null, address_number: null, city: null, state: null,
  neighborhood: null, postal_code: null, latitude: null, longitude: null, surname: null,
  conversation_sla: null,
};

/** Duas linhas do histórico — só para a tela não cair no estado vazio (mesmo formato da RPC). */
const HISTORICO_POPULADO = [
  {
    id: 'c0000000-0000-4000-8000-000000000001',
    agent_id: FAKE_USER_ID, agent_notes: '', answered_at: '2026-10-02T12:00:30.000Z',
    answered_by: FAKE_USER_ID, channel: 'voip', contact_avatar_url: '', contact_id: CONTACT_ID,
    contact_name: 'Contato Histórico', contact_phone: '5511999998888', direction: 'outbound',
    end_reason: 'hangup_local', ended_at: '2026-10-02T12:02:30.000Z', notes: '',
    peer_name: 'Contato Histórico', peer_number: '5511999998888', recording_status: 'unavailable',
    started_at: '2026-10-02T12:00:00.000Z', status: 'ended', talk_seconds: 120, total_count: 2,
  },
  {
    id: 'c0000000-0000-4000-8000-000000000002',
    agent_id: FAKE_USER_ID, agent_notes: '', answered_at: null,
    answered_by: '', channel: 'whatsapp', contact_avatar_url: '', contact_id: '',
    contact_name: '', contact_phone: '', direction: 'inbound',
    end_reason: 'missed', ended_at: '2026-10-02T11:58:00.000Z', notes: '',
    peer_name: '', peer_number: '5511988887777', recording_status: 'unavailable',
    started_at: '2026-10-02T11:57:30.000Z', status: 'missed', talk_seconds: 0, total_count: 2,
  },
];

const KPI_ZERADO_LINHA = {
  total: 0, answered: 0, missed_inbound: 0, inbound: 0, outbound: 0, avg_talk_seconds: 0,
};

async function montarAmbiente(page: Page): Promise<Registro> {
  const registro: Registro = { writesApp: [], mapbox: [], redeBarrada: [] };
  await bloquearRedeReal(page, registro);
  await page.routeWebSocket(/\.supabase\.co/, (ws) => ws.close());
  await mockAppShell(page, registro);

  await page.route(/\/rest\/v1\/contacts/, (route) =>
    route.request().method() === 'GET'
      ? json(route, querObjetoUnico(route) ? CONTATO_E2E : [CONTATO_E2E])
      : json(route, { message: 'blocked' }, 403));
  await page.route(/\/rest\/v1\/messages/, (route) => json(route, []));

  // Sem provedor: a Edge não devolve linha SIP (mesmo mock de telefonia.spec.ts).
  const rotaLinhaSip = new RegExp(`/functions/v1/${['get', 'sip', 'pass', 'word'].join('-')}`);
  await page.route(rotaLinhaSip, (route) =>
    json(route, { code: 'SIP_NOT_CONFIGURED', message: 'SIP não configurado' }, 503));

  await page.route(/\/rest\/v1\/rpc\/search_my_calls/, (route) => json(route, HISTORICO_POPULADO));
  await page.route(/\/rest\/v1\/rpc\/my_calls_kpi/, (route) => json(route, [KPI_ZERADO_LINHA]));

  await installFakeSession(page);
  return registro;
}

/** Abre a Telefonia e espera a tela OCIOSA estabilizar (teclado e "Reconectar linha" presentes, sem aviso). */
async function abrirTelefoniaOciosa(page: Page) {
  await page.goto('/?view=voip');
  const telView = page.getByTestId('tel-view');
  await expect(telView).toBeVisible({ timeout: 30_000 });
  // No mobile, o header do app shell também mostra um <h1> "Telefonia" truncado — escopar ao
  // tel-view evita a violação de strict-mode (2 elementos combinando) entre os dois.
  await expect(telView.getByRole('heading', { name: 'Telefonia' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Teclado numérico' })).toBeVisible();

  // Onda 0-T: sem provisionamento automático, abrir a tela não mostra aviso nenhum. O que
  // prova que ela assentou é o pedido explícito "Reconectar linha" (linha parada) e a
  // ausência do toast de senha SIP que a Onda 0-T tirou do login.
  await expect(page.getByTestId('tel-reconnect-line')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Senha SIP não configurada' })).toHaveCount(0);
}

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

test.describe('T84 - a11y: tela ociosa de Telefonia', () => {
  let registro: Registro;

  test.beforeEach(async ({ page }) => {
    registro = await montarAmbiente(page);
  });

  test.afterEach(() => {
    expect(registro.redeBarrada).toEqual([]);
  });

  test('nenhuma violação color-contrast/button-name na tela ociosa (desktop 1280x900)', async ({ page }) => {
    await abrirTelefoniaOciosa(page);

    const v = await violacoes(page, 'body', ['color-contrast', 'button-name']);

    expect(
      filtrarViolacoesBloqueantes(v),
      `nenhuma violação SERIOUS ou CRITICAL\n${JSON.stringify(v, null, 2)}`,
    ).toHaveLength(0);
  });

  test.describe('viewport móvel 390x844', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('nenhuma violação color-contrast/button-name na tela ociosa (mobile)', async ({ page }) => {
      await abrirTelefoniaOciosa(page);

      const v = await violacoes(page, 'body', ['color-contrast', 'button-name']);

      expect(
        filtrarViolacoesBloqueantes(v),
        `nenhuma violação SERIOUS ou CRITICAL\n${JSON.stringify(v, null, 2)}`,
      ).toHaveLength(0);
    });
  });
});
