/**
 * F90 (plano MULTIPLIX, Bloco J — testes/observabilidade/rollout) — E2E do
 * módulo Multiplix no navegador, hermético.
 *
 * O item pede `e2e/multiplix.spec.ts` rodando no `e2e-logado.yml`. O spec entra
 * no CI SEM tocar `.github/` nem config: o projeto `chromium-authenticated` do
 * `playwright.config.ts` é um CATCH-ALL (só tem `testIgnore`, não `testMatch`),
 * então todo spec novo de `e2e/` é coletado por ele — e é ele que o
 * `e2e-logado.yml` invoca. Mesma situação do `e2e/talkx-demo.spec.ts`, que o
 * `e2e/README.md` descreve como "roda no `e2e-logado.yml` via
 * `chromium-authenticated`".
 *
 * HERMÉTICO POR CONSTRUÇÃO (receita de `e2e/tarefas-quadro.spec.ts`): sessão
 * FALSA (`installFakeSession`), `storageState` zerado no `test.use` (o spec
 * NUNCA usa o `e2e/.auth/user.json` do projeto `setup`), app shell mockado
 * (`mockAppShell`), rede real barrada (`bloquearRedeReal`, conferida no
 * `afterEach`) e o WebSocket do Realtime fechado. As duas Edge Functions do
 * módulo (`multiplix-audience` e `multiplix-dispatch`), a de envio
 * (`multiplix-send`) e o roteador respondem por `page.route`: nenhum banco,
<<<<<<< HEAD
 * nenhuma credencial, nenhum secret novo, nenhum pedido a produção. Não há
 * banco algum envolvido — a sessão é falsa e toda a rede do módulo é mockada
 * (R1: nada de produção, nada de banco remoto).
 *
 * TELA DE 3 REGIÕES INLINE (F78/TL-010): o antigo `MultiplixComposerDialog`
 * foi removido — a composição vive na própria tela, em regiões
 * `role="region"`: "01 Público", "02 Composição" e "03 Prévia e revisão", com
 * o resumo/ações num rodapé fixo. O que este spec prova hoje:
 *   1. SELEÇÃO PERSISTENTE — marcar empresas e a contagem do rodapé fixo
 *      sobreviverem a "Carregar mais" (paginação ANEXA a página 1) e à edição
 *      de um filtro sem clicar "Buscar". A seleção TAMBÉM sobrevive à nova
 *      busca: `runSearch` NÃO limpa `selected` (F73/E131, comentário no
 *      próprio `runSearch`; origem: af9a275cd,
 *      src/components/multiplix/MultiplixView.tsx L188-190 — em código,
 *      runSearch só chama setRows([])/setRows(data), sem setSelected) —
 *      o público é o que o operador marcou; o filtro é só a lente.
 *      A prova de que a página 1 foi anexada é a linha "Mostrando N."
 *      SUMIR (vira 51 de 51), e não a contagem de <tr>, porque a tabela é
 *      VIRTUALIZADA (`useVirtualizer`, origem: 7fb708c41, MultiplixView.tsx
 *      L135; linha "Mostrando" em L460).
 *   2. COMPOSIÇÃO INLINE + CONTA N×M — a região "02 Composição" está SEMPRE
 *      visível (não há diálogo), a conta
 *      `N contatos × M blocos = K mensagens` aparece sempre, e o "Nome do
 *      disparo" é OPCIONAL: sem nome digitado, o disparo sai com o título
 *      sugerido (público + assunto) — provado no `name` que chega à Edge.
 *   3. CONFIRMAÇÃO — nada é criado com mensagem vazia (os dois botões nascem
 *      desabilitados) e "Salvar e iniciar agora" só chega à Edge DEPOIS do
 *      AlertDialog "Iniciar disparo agora?"; os placeholders entram pelos
 *      chips (`{{empresa}}`/`{{saudacao}}`) e viajam no `message_template`.
 *   4. PRÉVIA (região 03) — a mensagem é mostrada com `{{empresa}}` já
 *      substituído pela empresa do seletor "Visualizar como".
 *   5. MONITOR — abrir o disparo pela lista "Disparos recentes", ver o
 *      cabeçalho/progresso/destinatários e voltar.
 *
 * A CRIAÇÃO mudou de Edge: o diálogo mandava `create_draft` para
 * `multiplix-audience`; a tela inline usa `useCreateMultiplixDispatch`, que
 * manda `draft.create` para `multiplix-dispatch` (payload `payload`) e depois
 * `start` em `multiplix-send`. O fake reproduz esse contrato.
=======
 * nenhuma credencial, nenhum secret novo, nenhum pedido a produção.
 *
 * O que este spec prova (o que do aceite do F90 existe hoje na tela):
 *   1. SELEÇÃO PERSISTENTE — marcar empresas e a contagem do rodapé fixo
 *      sobreviverem a "Carregar mais" (paginação) e à edição de um filtro sem
 *      clicar "Buscar"; e a seleção ser LIMPA na nova busca (`runSearch`), que é
 *      o contrato declarado em `MultiplixView.tsx`.
 *   2. CONFIRMAÇÃO — o composer não cria nada com nome/mensagem vazios (os dois
 *      botões nascem desabilitados) e "Salvar e iniciar agora" só chega à Edge
 *      DEPOIS do AlertDialog "Iniciar disparo agora?"; os placeholders entram
 *      pelos chips (`{{empresa}}`/`{{saudacao}}`) e viajam no `message_template`.
 *   3. MONITOR — abrir o disparo pela lista "Disparos recentes", ver o
 *      cabeçalho/progresso/destinatários e voltar.
 *
 * NÃO cobertos aqui, de propósito (medido no código da ponta de 08/10/2026):
 *   - "prévia" e "confirmação bloqueada por placeholder inválido" NÃO existem na
 *     tela: `MultiplixComposerDialog.tsx` não tem prévia nem valida placeholder;
 *     o `preview`/`validate` com `multiplix_unknown_placeholder` vivem SÓ na Edge
 *     `multiplix-dispatch` (`actions/inspect.ts`) e têm teste Deno próprio
 *     (`actions/__tests__/inspect.test.ts`). Inventar asserção de UI para eles
 *     seria teste vermelho por feature inexistente — o que se prova aqui é o
 *     bloqueio que existe (campos vazios) e o caminho dos chips válidos.
>>>>>>> origin/main
 */
import { test, expect, type Page, type Route } from '@playwright/test';

import { bloquearRedeReal, json, mockAppShell, type Registro } from './fixtures/mapa-mocks';
import { installFakeSession } from './fixtures/talkx-demo';

// Deslogado de propósito: a sessão vem de `installFakeSession`, nunca do
// `storageState` do projeto `setup` (que exigiria login real).
test.use({
  storageState: { cookies: [], origins: [] },
<<<<<<< HEAD
  // 1440x900: as três regiões (grid de 3 colunas em `lg`) e o rodapé fixo
  // cabem sem corte.
=======
  // 1440x900: a tabela do público (6 colunas) e o rodapé fixo cabem sem corte.
>>>>>>> origin/main
  viewport: { width: 1440, height: 900 },
});

// O dev server frio compila o app inteiro na primeira navegação (mesmo ajuste
// de `tarefas-quadro.spec.ts` e `onboarding-dispensar.spec.ts`).
test.setTimeout(120_000);

// ---------------------------------------------------------------------------
// Backend fake do módulo (nada de banco real)
// ---------------------------------------------------------------------------

const PAGE_SIZE = 50; // igual ao `PAGE_SIZE` de `MultiplixView.tsx`
const DISPATCH_ID = '00000000-0000-4000-8000-00000000d001';
const EMPRESA_CHEIA = '51';
const EMPRESA_P1 = 'E2E Empresa 01';
const EMPRESA_P2 = 'E2E Empresa 02';
<<<<<<< HEAD
const TITULO_SUGERIDO = `Multiplix · 2 contatos · {{empresa}} {{saudacao}}`;
=======
>>>>>>> origin/main

/** Linha de `multiplix-audience`/`search` no shape que a tela consome. */
interface Empresa {
  company_id: string;
  company_name: string;
  ramo_atividade: string;
  uf: string | null;
  is_customer: boolean;
  is_supplier: boolean;
  is_carrier: boolean;
  destino_e164: string | null;
  destino_origem: string;
  motivo_inclusao: string;
}

/** Linha de `multiplix-dispatch`/`dispatch.list` (o `MultiplixDispatch` do hook). */
interface Disparo {
  id: string;
  name: string;
  message_template: string;
  status: 'draft' | 'sending' | 'paused' | 'completed';
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  delivered_count: number;
  outcome_unknown_count: number;
  started_at: string | null;
  paused_at: string | null;
  pause_reason: string | null;
  completed_at: string | null;
  created_at: string;
}

/** Linha de `multiplix-dispatch`/`recipients.list` (o `MultiplixRecipientRow`). */
interface Destinatario {
  id: string;
  company_name_snapshot: string | null;
  destino_e164: string | null;
  status: string;
  sent_at: string | null;
  error_message: string | null;
  personalized_message: string | null;
}

/** Chamada que chegou a uma Edge do módulo (é o que o spec asserta). */
interface Chamada {
  action: string;
  params: Record<string, unknown>;
}

interface BackendFake {
<<<<<<< HEAD
  /** POSTs em `functions/v1/multiplix-audience` (LEITURA do público). */
  audiencia: Chamada[];
  /** POSTs em `functions/v1/multiplix-dispatch` (lista/monitor + criação). */
=======
  /** POSTs em `functions/v1/multiplix-audience` (leitura do público + criação). */
  audiencia: Chamada[];
  /** POSTs em `functions/v1/multiplix-dispatch` (lista/monitor). */
>>>>>>> origin/main
  roteador: Chamada[];
  /** POSTs em `functions/v1/multiplix-send` (start/pause/cancel). */
  envios: Array<{ dispatchId: string; action: string }>;
  disparos: Disparo[];
  destinatarios: Destinatario[];
}

const CRIADO_EM = '2026-03-02T12:00:00.000Z';

function empresa(n: number, nome: string): Empresa {
  return {
    company_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    company_name: nome,
    ramo_atividade: 'Brindes',
    uf: 'SP',
    is_customer: false,
    is_supplier: true,
    is_carrier: false,
    destino_e164: `+5511900000${String(n).padStart(3, '0')}`,
    destino_origem: 'contato_pessoa',
    motivo_inclusao: 'fornecedor',
  };
}

/**
 * Página 0 cheia (50 linhas) + página 1 com 1 linha, das 51 do filtro: é o que
 * faz "Carregar mais (1 restante)" aparecer e a seleção da página 0 ter de
 * sobreviver ao append (`setRows((prev) => [...prev, ...data])`).
<<<<<<< HEAD
 *
 * A tabela é VIRTUALIZADA (`useVirtualizer`, overscan 12, container de 480px;
 * origem: 7fb708c41, src/components/multiplix/MultiplixView.tsx L135):
 * só a janela visível vira <tr>. Por isso o spec NÃO conta checkboxes — prova
 * o append pela linha "Mostrando N." (L460 do mesmo arquivo; some quando
 * 51 de 51 estão na tela).
=======
>>>>>>> origin/main
 */
function pagina(n: number): Empresa[] {
  if (n === 0) return Array.from({ length: PAGE_SIZE }, (_, i) => empresa(i + 1, `E2E Empresa ${String(i + 1).padStart(2, '0')}`));
  if (n === 1) return [empresa(51, 'E2E Empresa 51')];
  return [];
}

function disparo(over: Partial<Disparo> = {}): Disparo {
  return {
    id: DISPATCH_ID,
    name: 'E2E Disparo recente',
    message_template: 'Olá {{empresa}}, {{saudacao}}!',
    status: 'sending',
    total_recipients: 2,
    sent_count: 1,
    failed_count: 0,
    delivered_count: 1,
    outcome_unknown_count: 0,
    started_at: CRIADO_EM,
    paused_at: null,
    pause_reason: null,
    completed_at: null,
    created_at: CRIADO_EM,
    ...over,
  };
}

function destinatario(n: number, status: string): Destinatario {
  return {
    id: `00000000-0000-4000-8000-${String(n + 5000).padStart(12, '0')}`,
    company_name_snapshot: `E2E Empresa ${String(n).padStart(2, '0')}`,
    destino_e164: `+5511900000${String(n).padStart(3, '0')}`,
    status,
    sent_at: status === 'sent' || status === 'delivered' ? CRIADO_EM : null,
    error_message: null,
    personalized_message: 'Olá E2E Empresa, bom dia!',
  };
}

/**
 * As três Edges do módulo. Registre DEPOIS de `mockAppShell` — o Playwright casa
 * as rotas na ordem INVERSA de registro, então estas têm prioridade sobre o
 * catch-all `functions/v1/*` do shell (que devolveria `{}`).
 *
 * Contratos reais (lidos dos hooks, não inventados):
 *  - `useMultiplixAudience.invokeMultiplixAudience`: body `{ action, params }`,
<<<<<<< HEAD
 *    resposta `{ data: T }` (leitura do público).
 *  - `useMultiplixDispatches.invokeMultiplixDispatch`: body `{ action, payload }`,
 *    resposta `{ data, meta? }` desembrulhada por `readMultiplixList`.
 *  - `useCreateMultiplixDispatch`: body `{ action: 'draft.create', payload }` com
 *    `{ name, message_template, company_ids, contact_ids, client_request_id,
 *    scheduled_at, confirm_over_limit }`; resposta `{ data: { dispatch_id,
 *    recipient_count, created } }`.
=======
 *    resposta `{ data: T }`.
 *  - `useMultiplixDispatches.invokeMultiplixDispatch`: body `{ action, payload }`,
 *    resposta `{ data, meta? }` desembrulhada por `readMultiplixList`.
>>>>>>> origin/main
 *  - `invokeMultiplixSend`: body `{ dispatchId, action }`, resposta `{ ok }`.
 */
async function mockMultiplix(page: Page, backend: BackendFake): Promise<void> {
  const corpo = (route: Route) =>
    (route.request().postDataJSON() ?? {}) as {
      action?: string;
      params?: Record<string, unknown>;
      payload?: Record<string, unknown>;
      dispatchId?: string;
    };

<<<<<<< HEAD
  // ── Leitura do público (multiplix-audience) ───────────────────────────────
=======
  // ── Leitura do público + criação do disparo (multiplix-audience) ──────────
>>>>>>> origin/main
  await page.route(/\/functions\/v1\/multiplix-audience/, (route: Route) => {
    const { action = '', params = {} } = corpo(route);
    backend.audiencia.push({ action, params });
    switch (action) {
      case 'list_ramos':
        return json(route, { data: [{ ramo_atividade: 'Brindes', total: 51 }] });
      case 'list_ufs':
        return json(route, { data: [{ uf: 'SP', total: 51 }] });
      case 'count':
        return json(route, { data: 51 });
      case 'search':
        return json(route, { data: pagina(Number(params.page ?? 0)) });
<<<<<<< HEAD
      default:
        return json(route, { error: `acao nao prevista no spec: ${action}` }, 400);
    }
  });

  // ── Lista/monitor + criação (multiplix-dispatch) ──────────────────────────
  await page.route(/\/functions\/v1\/multiplix-dispatch/, (route: Route) => {
    const { action = '', payload = {} } = corpo(route);
    backend.roteador.push({ action, params: payload });
    switch (action) {
      case 'draft.create': {
        // A Edge cria o disparo na transação e devolve o id; o monitor (que abre
        // logo depois) lê esse id em `dispatch.list`. O fake faz o mesmo.
        const nome = String(payload.name ?? '');
        const empresaIds = Array.isArray(payload.company_ids) ? (payload.company_ids as string[]) : [];
        backend.disparos = [
          disparo({
            id: DISPATCH_ID,
            name: nome,
            message_template: String(payload.message_template ?? ''),
            total_recipients: empresaIds.length,
          }),
=======
      case 'create_draft': {
        // A Edge cria o disparo na transação e devolve o id; o monitor (que abre
        // logo depois) lê esse id em `dispatch.list`. O fake faz o mesmo.
        const nome = String(params.name ?? '');
        backend.disparos = [
          disparo({ id: DISPATCH_ID, name: nome, message_template: String(params.message_template ?? '') }),
>>>>>>> origin/main
          ...backend.disparos.filter((d) => d.id !== DISPATCH_ID),
        ];
        return json(route, {
          data: {
            dispatch_id: DISPATCH_ID,
<<<<<<< HEAD
            recipient_count: empresaIds.length,
=======
            recipient_count: Array.isArray(params.company_ids) ? params.company_ids.length : 0,
>>>>>>> origin/main
            created: true,
          },
        });
      }
<<<<<<< HEAD
=======
      default:
        return json(route, { error: `acao nao prevista no spec: ${action}` }, 400);
    }
  });

  // ── Lista/monitor (multiplix-dispatch) ────────────────────────────────────
  await page.route(/\/functions\/v1\/multiplix-dispatch/, (route: Route) => {
    const { action = '', payload = {} } = corpo(route);
    backend.roteador.push({ action, params: payload });
    switch (action) {
>>>>>>> origin/main
      case 'dispatch.list': {
        const alvo = payload.dispatch_id;
        const linhas = typeof alvo === 'string'
          ? backend.disparos.filter((d) => d.id === alvo)
          : backend.disparos;
        return json(route, { data: { dispatches: linhas, total: linhas.length } });
      }
      case 'recipients.list': {
        // O monitor pede 3 leituras: a lista, a página de `skipped` (contagem do
        // progresso) e a do filtro escolhido. Só o filtro devolve linhas.
        const filtro = typeof payload.status === 'string' ? payload.status : 'all';
        const linhas = filtro === 'all'
          ? backend.destinatarios
          : backend.destinatarios.filter((d) => d.status === filtro);
        return json(route, { data: { recipients: linhas, total: linhas.length } });
      }
      default:
        return json(route, { error: `acao nao prevista no spec: ${action}` }, 400);
    }
  });

  // ── Motor de envio (multiplix-send) ───────────────────────────────────────
  await page.route(/\/functions\/v1\/multiplix-send/, (route: Route) => {
    const { dispatchId = '', action = '' } = corpo(route);
    backend.envios.push({ dispatchId, action });
    return json(route, { ok: true });
  });
}

// ---------------------------------------------------------------------------
// Helpers de tela
// ---------------------------------------------------------------------------

async function entraEmMultiplix(page: Page): Promise<void> {
  await page.goto('/?view=multiplix');
  await expect(page.getByRole('heading', { name: 'Multiplix' })).toBeVisible({ timeout: 60_000 });
}

async function buscar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Buscar' }).click();
  // O `hasSearched` liga a tabela; a primeira linha é a prova de que a página 0
  // chegou (o `count` é uma RPC independente e pode responder antes/depois).
  await expect(page.getByRole('cell', { name: EMPRESA_P1, exact: true })).toBeVisible();
}

<<<<<<< HEAD
/** Rodapé fixo da seleção (dentro da região 01). */
=======
/** Rodapé fixo da seleção (só existe com `selected.size > 0`). */
>>>>>>> origin/main
function rodapeSelecao(page: Page, quantas: number) {
  return page.getByText(`${quantas} empresa(s) selecionada(s)`);
}

/** Marca a empresa pelo `aria-label` do checkbox da linha. */
async function marcar(page: Page, nome: string): Promise<void> {
  await page.getByRole('checkbox', { name: `Selecionar ${nome}` }).click();
}

<<<<<<< HEAD
/** Região da tela de 3 painéis (o `role="region"` com o rótulo do passo). */
function regiao(page: Page, nome: string) {
  return page.getByRole('region', { name: nome });
}

=======
>>>>>>> origin/main
async function preparar(page: Page, backend: BackendFake): Promise<Registro> {
  const registro: Registro = { writesApp: [], mapbox: [], redeBarrada: [] };

  // O guarda vai PRIMEIRO: o Playwright casa as rotas na ordem inversa, então ele
  // é o último a valer — só pega o que nenhum mock específico cobriu.
  await bloquearRedeReal(page, registro);
  // O WebSocket do Realtime NÃO passa por `page.route`; sem esta linha o monitor
  // abriria um socket para o host real do Supabase. Nada é enviado — não conecta.
  await page.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await mockAppShell(page, registro);
  await installFakeSession(page);
  // Leituras que o catch-all de `mockAppShell` deixa DE FORA por desenho
  // (lookahead negativo em contacts/messages).
  await page.route(/\/rest\/v1\/contacts/, (route) => json(route, []));
  await page.route(/\/rest\/v1\/messages/, (route) => json(route, []));
  await mockMultiplix(page, backend);

  return registro;
}

function backendVazio(): BackendFake {
  return {
    audiencia: [],
    roteador: [],
    envios: [],
    disparos: [disparo()],
    destinatarios: [destinatario(1, 'delivered'), destinatario(2, 'pending')],
  };
}

<<<<<<< HEAD
/** Quantas vezes uma Edge de criação foi chamada (nunca antes da confirmação). */
function criacoes(backend: BackendFake) {
  return backend.roteador.filter((c) => c.action === 'draft.create');
}

// ---------------------------------------------------------------------------

test.describe('Multiplix — E2E do módulo (F90, tela de 3 regiões)', () => {
=======
// ---------------------------------------------------------------------------

test.describe('Multiplix — E2E do módulo (F90)', () => {
>>>>>>> origin/main
  let registro: Registro;
  let backend: BackendFake;

  test.beforeEach(async ({ page }) => {
    backend = backendVazio();
    registro = await preparar(page, backend);
  });

  test.afterEach(() => {
    // Nenhuma requisição escapou dos mocks: prova de que a spec não toca
    // Supabase/Mapbox de verdade.
    expect(registro.redeBarrada).toEqual([]);
  });

<<<<<<< HEAD
  test('seleção persiste na paginação, na edição do filtro e na nova busca', async ({ page }) => {
    await entraEmMultiplix(page);
    await buscar(page);

    // O count da RPC independente aparece acima da tabela; a tabela é
    // VIRTUALIZADA (7fb708c41, MultiplixView.tsx L135), então "Mostrando 50."
    // (L460 do mesmo arquivo) prova que a página 0 (50 de 51) está carregada
    // sem contar <tr>.
    await expect(page.getByText(/empresa\(s\) no filtro atual/)).toContainText(EMPRESA_CHEIA);
    await expect(page.getByText(/empresa\(s\) no filtro atual/)).toContainText('Mostrando 50');

=======
  test('seleção persiste na paginação e ao editar o filtro, e é limpa na nova busca', async ({ page }) => {
    await entraEmMultiplix(page);
    await buscar(page);

    // O count da RPC independente aparece acima da tabela.
    await expect(page.getByText(/empresa\(s\) no filtro atual/)).toContainText(EMPRESA_CHEIA);

    // Página 0 = 50 linhas (limite do backend), com "Carregar mais" porque há 51.
    await expect(page.getByRole('checkbox', { name: /^Selecionar E2E Empresa / })).toHaveCount(PAGE_SIZE);
>>>>>>> origin/main
    const carregarMais = page.getByRole('button', { name: /Carregar mais/ });
    await expect(carregarMais).toContainText('1 restante');

    // Seleciona duas empresas da primeira página.
    await marcar(page, EMPRESA_P1);
    await marcar(page, EMPRESA_P2);
    await expect(rodapeSelecao(page, 2)).toBeVisible();

    // (a) A seleção sobrevive ao "Carregar mais": a página 1 é ANEXADA
<<<<<<< HEAD
    // (`[...prev, ...data]`), "Mostrando" some (51 de 51) e o botão de paginar
    // desaparece (não há página 2) — o que estava marcado continua marcado.
    await carregarMais.click();
    await expect(page.getByText(/empresa\(s\) no filtro atual/)).not.toContainText('Mostrando');
    await expect(carregarMais).toHaveCount(0);
=======
    // (`[...prev, ...data]`) e o que estava marcado continua marcado.
    await carregarMais.click();
    await expect(page.getByRole('checkbox', { name: /^Selecionar E2E Empresa / })).toHaveCount(51);
    await expect(page.getByRole('cell', { name: 'E2E Empresa 51', exact: true })).toBeVisible();
>>>>>>> origin/main
    await expect(rodapeSelecao(page, 2)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P1}` })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P2}` })).toBeChecked();

<<<<<<< HEAD
    // (b) A seleção sobrevive a editar um filtro SEM clicar "Buscar": o filtro
    // de público é estado separado da lista; só `runSearch` refaz a busca.
    // Por que o botão "Público" + checkbox "Cliente" e não o campo "Nome da
    // empresa..." (que continua existindo — MultiplixView.tsx L447, af9a275cd)?
    // Digitar no nome dispara o debounce E126 (L240: buscarAposDigitar chama
    // runSearch 300 ms depois, mesmo commit), que dá setRows([]) e remonta as
    // linhas no meio da asserção — flaky. O toggle de papel (botão "Público"
    // L377 + checkbox "Cliente" via ROLE_LABELS L37, origem 614ec7210) muda só
    // o estado do filtro, sem disparar busca: determinístico.
    await page.getByRole('button', { name: 'Público' }).click();
    await page.getByRole('checkbox', { name: 'Cliente' }).click();
    await expect(rodapeSelecao(page, 2)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P1}` })).toBeChecked();

    // (c) Contrato declarado no `runSearch` (F73/E131): a NOVA BUSCA NÃO limpa a
    // seleção — o público é o que o operador marcou; o filtro é só a lente
    // (origem: af9a275cd, src/components/multiplix/MultiplixView.tsx L188-190;
    // em código, runSearch só chama setRows([])/setRows(data), sem setSelected).
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByRole('cell', { name: EMPRESA_P1, exact: true })).toBeVisible();
    await expect(rodapeSelecao(page, 2)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P1}` })).toBeChecked();

    // O spec não escreveu nada: nenhuma Edge de criação foi chamada por engano.
    expect(criacoes(backend)).toHaveLength(0);
    expect(backend.envios).toHaveLength(0);
  });

  test('composição inline: conta N×M, título sugerido opcional e start só depois do AlertDialog', async ({ page }) => {
=======
    // (b) A seleção sobrevive a editar um filtro SEM clicar "Buscar" (os filtros
    // são estado separado; só `runSearch` limpa a seleção).
    await page.getByPlaceholder('Nome da empresa...').fill('brindes');
    await expect(rodapeSelecao(page, 2)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P1}` })).toBeChecked();

    // (c) Contrato declarado no `runSearch`: a NOVA BUSCA limpa a seleção (o id
    // fantasma de um resultado antigo não pode ir para um disparo real).
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(rodapeSelecao(page, 2)).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: `Selecionar ${EMPRESA_P1}` })).not.toBeChecked();

    // O spec não escreveu nada: nenhuma Edge de criação foi chamada por engano.
    expect(backend.audiencia.filter((c) => c.action === 'create_draft')).toHaveLength(0);
    expect(backend.envios).toHaveLength(0);
  });

  test('confirmação: nada é criado com campos vazios e o start só sai depois do AlertDialog', async ({ page }) => {
>>>>>>> origin/main
    await entraEmMultiplix(page);
    await buscar(page);
    await marcar(page, EMPRESA_P1);
    await marcar(page, EMPRESA_P2);

<<<<<<< HEAD
    // As três regiões da tela inline, e NENHUM diálogo de composição.
    await expect(regiao(page, '01 Público')).toBeVisible();
    const composicao = regiao(page, '02 Composição');
    await expect(composicao).toBeVisible();
    await expect(regiao(page, '03 Prévia e revisão')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // A conta N×M fica SEMPRE visível: 2 selecionadas, 0 blocos (mensagem vazia).
    const contagem = page.getByTestId('multiplix-contagem-mensagens');
    await expect(contagem).toHaveText('2 contatos × 0 blocos = 0 mensagens');

    // O nome é OPCIONAL: sem digitar nada, o rodapé mostra o placeholder e a
    // região 02 anuncia o título sugerido.
    await expect(page.getByText('Novo disparo')).toBeVisible();
    // Com a mensagem ainda vazia o assunto entra em branco e a sugestão é só o
    // módulo + a contagem (o `filter(Boolean)` do `suggestedName` remove o vazio).
    await expect(composicao.getByText('Título sugerido: Multiplix · 2 contatos')).toBeVisible();

    // Com mensagem vazia os dois caminhos ficam desabilitados.
    const salvarRascunho = page.getByRole('button', { name: 'Salvar rascunho' });
    const iniciarAgora = page.getByRole('button', { name: 'Salvar e iniciar agora' });
    await expect(salvarRascunho).toBeDisabled();
    await expect(iniciarAgora).toBeDisabled();

    // Preenche a mensagem pelos CHIPS (os tokens válidos da região 02).
    await composicao.getByRole('button', { name: 'inserir a empresa na mensagem' }).click();
    await composicao.getByRole('button', { name: 'inserir a saudação na mensagem' }).click();
    // `textbox` (e não `getByLabel`): os chips também têm "mensagem" no
    // aria-label ("inserir a empresa na mensagem"), o que torna `getByLabel`
    // ambíguo.
    const mensagem = composicao.getByRole('textbox', { name: 'Mensagem' });
    await expect(mensagem).toHaveValue('{{empresa}} {{saudacao}}');
    // 1 bloco de texto passa a contar: 2 × 1 = 2.
    await expect(contagem).toHaveText('2 contatos × 1 bloco = 2 mensagens');
    // Com a mensagem preenchida o assunto do título sugerido acompanha.
    await expect(composicao.getByText(`Título sugerido: ${TITULO_SUGERIDO}`)).toBeVisible();
    await expect(salvarRascunho).toBeEnabled();
    await expect(iniciarAgora).toBeEnabled();
=======
    await page.getByRole('button', { name: 'Criar disparo' }).click();
    const composer = page.getByRole('dialog');
    await expect(composer.getByText('Novo disparo Multiplix')).toBeVisible();
    await expect(composer.getByText(`2 empresa(s) selecionada(s) da busca.`)).toBeVisible();

    // Bloqueio que EXISTE hoje no composer: sem nome e sem mensagem os dois
    // caminhos ficam desabilitados (não há validação de placeholder na tela).
    const salvarRascunho = composer.getByRole('button', { name: 'Salvar rascunho' });
    const iniciarAgora = composer.getByRole('button', { name: 'Salvar e iniciar agora' });
    await expect(salvarRascunho).toBeDisabled();
    await expect(iniciarAgora).toBeDisabled();

    // Preenche o nome e a mensagem pelos CHIPS (os tokens válidos do composer).
    await composer.getByPlaceholder('Ex.: Convite feira 2026').fill('Convite feira 2026');
    await composer.getByRole('button', { name: '+ Empresa' }).click();
    await composer.getByRole('button', { name: '+ Saudação' }).click();
    const mensagem = composer.getByPlaceholder('Olá {{empresa}}, {{saudacao}}!');
    await expect(mensagem).toHaveValue('{{empresa}} {{saudacao}}');
    await expect(salvarRascunho).toBeEnabled();
>>>>>>> origin/main

    // "Salvar e iniciar agora" NÃO cria nada sozinho: abre o AlertDialog.
    await iniciarAgora.click();
    const confirmacao = page.getByRole('alertdialog');
    await expect(confirmacao.getByText('Iniciar disparo agora?')).toBeVisible();
    await expect(confirmacao.getByText(/Isso envia mensagens reais no WhatsApp para 2 empresa\(s\)/)).toBeVisible();
<<<<<<< HEAD
    expect(criacoes(backend)).toHaveLength(0);
    expect(backend.envios).toHaveLength(0);

    // Só a confirmação explícita chama a Edge: `draft.create` em
    // `multiplix-dispatch` com os company_ids da seleção e o template com os
    // placeholders; o `name` sai do TÍTULO SUGERIDO (o campo ficou vazio), e
    // depois vem o start em background.
    await confirmacao.getByRole('button', { name: 'Iniciar agora' }).click();

    await expect.poll(() => criacoes(backend).length).toBe(1);
    const criacao = criacoes(backend)[0];
    expect(criacao.params.name).toBe(TITULO_SUGERIDO);
=======
    expect(backend.audiencia.filter((c) => c.action === 'create_draft')).toHaveLength(0);
    expect(backend.envios).toHaveLength(0);

    // Só a confirmação explícita chama a Edge: create_draft com os company_ids da
    // seleção e o template com os placeholders, e depois o start em background.
    await confirmacao.getByRole('button', { name: 'Iniciar agora' }).click();

    await expect.poll(() => backend.audiencia.filter((c) => c.action === 'create_draft').length).toBe(1);
    const criacao = backend.audiencia.find((c) => c.action === 'create_draft')!;
    expect(criacao.params.name).toBe('Convite feira 2026');
>>>>>>> origin/main
    expect(criacao.params.message_template).toBe('{{empresa}} {{saudacao}}');
    expect(criacao.params.company_ids).toEqual([
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
    ]);
    expect(criacao.params.confirm_over_limit).toBe(false);

    await expect.poll(() => backend.envios.length).toBe(1);
    expect(backend.envios[0]).toEqual({ dispatchId: DISPATCH_ID, action: 'start' });

<<<<<<< HEAD
    // `onCreated` abre o monitor do disparo recém-criado, com o título sugerido.
    await expect(page.getByRole('heading', { name: TITULO_SUGERIDO })).toBeVisible();
  });

  test('prévia (região 03) substitui {{empresa}} pela empresa vista', async ({ page }) => {
    await entraEmMultiplix(page);
    await buscar(page);
    await marcar(page, EMPRESA_P1);

    const previa = regiao(page, '03 Prévia e revisão');
    await expect(previa.getByText('Prévia da mensagem · não enviada')).toBeVisible();

    // O seletor "Visualizar como" cai na primeira empresa selecionada enquanto
    // o operador não escolhe outra.
    await expect(previa.getByLabel('Visualizar como')).toContainText(EMPRESA_P1);

    await regiao(page, '02 Composição').getByRole('textbox', { name: 'Mensagem' }).fill('Olá {{empresa}}, tudo bem?');
    await expect(previa.getByText(`Olá ${EMPRESA_P1}, tudo bem?`)).toBeVisible();
    // 1 contato × 1 bloco = 1 mensagem (singular "contato"/"mensagem").
    await expect(page.getByTestId('multiplix-contagem-mensagens')).toHaveText('1 contato × 1 bloco = 1 mensagem');

    // Prévia é local: nada foi criado nem enviado.
    expect(criacoes(backend)).toHaveLength(0);
    expect(backend.envios).toHaveLength(0);
=======
    // `onCreated` abre o monitor do disparo recém-criado.
    await expect(page.getByRole('heading', { name: 'Convite feira 2026' })).toBeVisible();
>>>>>>> origin/main
  });

  test('monitor: abre pelo disparo recente, mostra progresso/destinatários e volta', async ({ page }) => {
    await entraEmMultiplix(page);

    // A lista de recentes vem da Edge (`dispatch.list`) já no mount.
    const recente = page.getByRole('button', { name: /E2E Disparo recente/ });
    await expect(recente).toBeVisible();
    await recente.click();

    // Cabeçalho do monitor + métricas do disparo.
    await expect(page.getByRole('heading', { name: 'E2E Disparo recente' })).toBeVisible();
    await expect(page.getByText('Enviadas')).toBeVisible();
    await expect(page.getByText('1 de 2')).toBeVisible();

    // O monitor lê o disparo PELO ID (não pela página de recentes) e a lista de
    // destinatários pela ação `recipients.list`.
    expect(backend.roteador.filter((c) => c.action === 'dispatch.list').some((c) => c.params.dispatch_id === DISPATCH_ID)).toBe(true);
    await expect(page.getByText(EMPRESA_P1)).toBeVisible();
    await expect(page.getByText('Entregue', { exact: true })).toBeVisible();

    // Voltar devolve a tela de busca do módulo.
    await page.getByRole('button', { name: 'Voltar aos disparos' }).click();
    await expect(page.getByRole('button', { name: 'Buscar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Multiplix' })).toBeVisible();
  });
});
