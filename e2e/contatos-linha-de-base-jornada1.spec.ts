/**
 * CT-001 — linha de base da Jornada 1 do PLANO_CONTATOS_POR_JORNADA: quantos cliques
 * e quantos segundos o vendedor gasta da abertura de Contatos até a conversa aberta.
 * A meta do plano é 3 cliques / 5 s; ESTA spec só MEDE (não afirma a meta) — é o
 * "antes" contra o qual as próximas etapas provam ganho.
 *
 * HERMÉTICO (mesma receita de `contacts-snapshots.spec.ts`): sessão FALSA
 * (`installFakeSession`), app shell mockado (`mockAppShell`), contatos falsos em memória
 * e a rede real barrada (`bloquearRedeReal`, conferida no afterEach). O tempo medido é
 * TEMPO DE INTERFACE com backend mockado: não inclui rede real nem banco de produção —
 * é piso, não o tempo do vendedor em produção.
 *
 * Duas rotas, nos viewports 360 e 1280 px:
 *   A) busca o nome → "Conversar" do próprio card;
 *   B) busca o nome → abre a ficha → "Conversar" da ficha.
 * Conta cliques e campos digitados (rolagem não conta). O cronômetro começa antes do
 * `goto('/?view=contacts')` e para quando o inbox mostra o `<h2>` com o nome do
 * contato (mesmo critério de `contacts-detail.spec.ts`). Antes de medir, a página
 * visita Contatos e o Inbox uma vez (aquecimento): sem isso o número media a
 * compilação sob demanda do Vite de desenvolvimento, não a jornada. O resultado sai
 * em `linha-de-base.json` (anexo do teste) e no console, com `msAteBusca` (tela de
 * Contatos pronta para digitar — no Vite de desenvolvimento é dominado pelo recarregar
 * de centenas de módulos sem bundle), `ms` (conversa aberta) e `msJornada` (`ms` menos
 * `msAteBusca`: só a jornada do vendedor, da busca à conversa).
 *
 *     bun run test:e2e -- --project=chromium-contatos-linha-de-base
 */
import { test, expect, type Page } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { installFakeSession } from './fixtures/talkx-demo';
import { dispensarOnboarding } from './fixtures/onboarding';
import { contactCards } from './fixtures/contacts-page';
import { bloquearRedeReal, json, mockAppShell, querObjetoUnico, type Registro } from './fixtures/mapa-mocks';

const AGORA = new Date('2026-09-15T12:00:00.000Z');

const NOMES = [
  'Ana Beatriz Souza', 'Bruno Carvalho', 'Carla Mendes', 'Diego Fernandes', 'Eduarda Lima',
  'Felipe Rocha', 'Gabriela Nunes', 'Henrique Alves', 'Isabela Prado', 'Joana Teixeira',
  'Kleber Antunes', 'Larissa Moura', 'Marcelo Duarte', 'Natalia Freitas', 'Otavio Ramos',
];
const TIPOS = ['cliente', 'fornecedor', 'transportadora', 'colaborador', 'prestador_servico', 'parceiro'];

const CONTATOS = NOMES.map((nome, i) => {
  const n = i + 1;
  const criado = new Date(AGORA.getTime() - n * 86_400_000).toISOString();
  return {
    id: `00000000-0000-4000-9001-${String(n).padStart(12, '0')}`,
    name: nome, nickname: null, surname: null, job_title: null,
    company: n % 3 === 0 ? `Empresa ${n}` : null,
    phone: `55119${String(70000000 + n * 1111).padStart(8, '0')}`,
    email: null, contact_type: TIPOS[i % TIPOS.length],
    created_at: criado, updated_at: criado, deleted_at: null, is_lid_legacy: false,
    tags: [], avatar_url: null, address: null, address_number: null, neighborhood: null,
    city: null, state: null, postal_code: null, latitude: null, longitude: null,
    assigned_to: null, queue_id: null,
  };
});

/** O contato da jornada: no meio da lista, para a busca ter o que filtrar. */
const ALVO = CONTATOS[9];

async function mockBackendContatos(page: Page): Promise<void> {
  await page.route(/\/rest\/v1\/contacts/, (route) => {
    if (route.request().method() !== 'GET') return json(route, { message: 'blocked' }, 403);
    // O inbox abre o contato com `contacts?id=eq.<uuid>` (useRealtimeInbox): responde o
    // contato DAQUELE id, não o primeiro da lista.
    const id = /[?&]id=eq\.([0-9a-f-]{36})/.exec(route.request().url())?.[1];
    const lista = id ? CONTATOS.filter((c) => c.id === id) : CONTATOS;
    return json(route, querObjetoUnico(route) ? (lista[0] ?? null) : lista);
  });
  await page.route(/\/rest\/v1\/rpc\/search_contacts/, (route) => {
    const corpo = (route.request().postDataJSON() ?? {}) as { search_term?: string };
    const termo = (corpo.search_term ?? '').trim().toLowerCase();
    const achados = termo
      ? CONTATOS.filter((c) => c.name.toLowerCase().includes(termo) || (c.company ?? '').toLowerCase().includes(termo))
      : CONTATOS;
    return json(route, achados.map((c) => ({ ...c, total_count: achados.length })));
  });
  await page.route(/\/rest\/v1\/rpc\/contacts_count_by_type/, (route) =>
    json(route, TIPOS.map((t) => ({ contact_type: t, count: CONTATOS.filter((c) => c.contact_type === t).length }))));
  await page.route(/\/rest\/v1\/rpc\/get_last_message_dates/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/rpc\/can_delete_contacts/, (route) =>
    json(route, CONTATOS.map((c) => ({ contact_id: c.id, can_delete: true }))));
  await page.route(/\/rest\/v1\/rpc\/(get_team_inbox|inbox_unread_total)/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/messages/, (route) => json(route, []));
}

const CARREGANDO_MODULO = 'Carregando conteúdo do módulo';

/** Compila e carrega os módulos de Contatos e do Inbox antes do cronômetro. */
async function aquecer(page: Page): Promise<void> {
  for (const view of ['contacts', 'inbox']) {
    await page.goto(`/?view=${view}`);
    await dispensarOnboarding(page);
    await expect(page.getByRole('main', { name: 'Conteúdo principal' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(CARREGANDO_MODULO, { exact: false })).toHaveCount(0, { timeout: 60_000 });
  }
}

type Rota = 'A-card' | 'B-ficha';

interface Medida {
  rota: Rota;
  largura: number;
  cliques: number;
  digitacoes: number;
  msAteBusca: number;
  ms: number;
  msJornada: number;
}

const LARGURAS = [360, 1280] as const;
const ROTAS: Array<{ rota: Rota; descricao: string }> = [
  { rota: 'A-card', descricao: 'busca → "Conversar" do card' },
  { rota: 'B-ficha', descricao: 'busca → ficha → "Conversar" da ficha' },
];

for (const largura of LARGURAS) {
  test.describe(`CT-001 — linha de base Contatos → conversa (${largura}px)`, () => {
    test.use({ viewport: { width: largura, height: 800 }, storageState: { cookies: [], origins: [] } });

    let registro: Registro;

    test.beforeEach(async ({ page }) => {
      registro = { writesApp: [], mapbox: [], redeBarrada: [] };
      // Só o Date fica parado: `clock.install` congelaria o setTimeout que abre o chat.
      await page.clock.setFixedTime(AGORA);
      await bloquearRedeReal(page, registro);
      await mockAppShell(page, registro);
      await mockBackendContatos(page);
      await installFakeSession(page);
      test.setTimeout(150_000);
      await aquecer(page);
    });

    test.afterEach(() => {
      expect(registro.redeBarrada ?? []).toEqual([]);
    });

    for (const { rota, descricao } of ROTAS) {
      test(`rota ${rota}: ${descricao}`, async ({ page }, testInfo) => {
        let cliques = 0;
        let digitacoes = 0;

        const inicio = performance.now();
        await page.goto('/?view=contacts');
        // O overlay de boas-vindas não faz parte da jornada (fixture comum das specs).
        await dispensarOnboarding(page);

        const busca = page.getByRole('textbox', { name: 'Buscar por nome, apelido ou empresa' });
        await expect(busca).toBeVisible({ timeout: 30_000 });
        const msAteBusca = Math.round(performance.now() - inicio);
        await busca.fill(ALVO.name);
        digitacoes += 1;

        const cards = contactCards(page);
        await expect(cards).toHaveCount(1, { timeout: 20_000 });
        const card = cards.first();

        if (rota === 'A-card') {
          await card.getByTitle('Conversar').click();
          cliques += 1;
        } else {
          await card.click({ position: { x: 80, y: 90 } });
          cliques += 1;
          const ficha = page.getByRole('dialog', { name: `Detalhes do contato ${ALVO.name}` });
          await expect(ficha).toBeVisible({ timeout: 15_000 });
          await ficha.getByRole('button', { name: /Conversar/ }).click();
          cliques += 1;
        }

        await expect(page).toHaveURL(/[?&]view=inbox/, { timeout: 20_000 });
        await expect(page.getByRole('heading', { level: 2, name: ALVO.name })).toBeVisible({ timeout: 20_000 });
        const ms = Math.round(performance.now() - inicio);

        const medida: Medida = { rota, largura, cliques, digitacoes, msAteBusca, ms, msJornada: ms - msAteBusca };
        // eslint-disable-next-line no-console
        console.log(`[CT-001 linha de base] ${JSON.stringify(medida)}`);
        await testInfo.attach('linha-de-base.json', {
          body: JSON.stringify({ ...medida, ressalva: 'tempo de interface com backend mockado; não inclui rede real' }, null, 2),
          contentType: 'application/json',
        });
      });
    }
  });
}
