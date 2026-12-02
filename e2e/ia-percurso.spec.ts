/**
 * IA-186 — E2E do percurso de IA no Inbox: gerar sugestão → aplicar no compositor →
 * enviar → rodar a análise da conversa → ver a análise no Histórico.
 *
 * Deslogado e determinístico (mesmo padrão de `a11y-inbox-teams.spec.ts`): sessão FALSA
 * (`installFakeSession`), app shell mockado (`mockAppShell`) e a rede real do Supabase
 * BARRADA (`bloquearRedeReal`, conferida no `afterEach`). As edges de IA, o RPC de
 * enfileiramento e a edge de entrega são mockados aqui: nenhum provedor de IA é chamado e
 * nenhuma mensagem sai pelo WhatsApp. A versão contra o backend real de IA depende do
 * ambiente de ensaio (IA-010).
 *
 * Ordem das rotas: o Playwright considera primeiro a ÚLTIMA rota registrada, então os mocks
 * específicos vêm DEPOIS do bloqueio e do app shell.
 */
import { test, expect, type Page, type Locator } from '@playwright/test';
import { mockAppShell, json, bloquearRedeReal, type Registro } from './fixtures/mapa-mocks';
import { installFakeSession } from './fixtures/talkx-demo';

const DONO = '00000000-0000-4000-8000-000000000001';
const CONTATO_ID = '11111111-1111-4111-8111-111111111111';
const MENSAGEM_ENFILEIRADA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TEXTO_IA = 'Texto IA E2E: posso te enviar a proposta hoje';

// `conversation_status` + `assigned_to` = usuário fake: o filtro padrão do Inbox
// ("Em atendimento") só lista conversa aberta e atribuída a quem está logado.
const CONTATO = {
  id: CONTATO_ID,
  name: 'Contato IA Sintetico',
  phone: '5511900000001',
  conversation_status: 'open',
  assigned_to: DONO,
  queue_id: null,
  unread_messages: 0,
  created_at: '2026-10-01T12:00:00.000Z',
  updated_at: new Date().toISOString(),
};

// A análise exige ao menos 5 mensagens no período padrão (7 dias): datas relativas a
// agora, para o teste não envelhecer.
function mensagens() {
  const agora = Date.now();
  return Array.from({ length: 6 }, (_, i) => ({
    id: `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${i}`,
    contact_id: CONTATO_ID,
    content: `Mensagem sintetica ${i}`,
    sender: i % 2 === 0 ? 'contact' : 'agent',
    message_type: 'text',
    is_read: true,
    status: 'read',
    created_at: new Date(agora - (6 - i) * 60_000).toISOString(),
  }));
}

const ANALISE = {
  summary: 'Resumo IA E2E: cliente pediu proposta',
  status: 'pendente',
  keyPoints: ['Pediu proposta'],
  nextSteps: ['Enviar proposta'],
  sentiment: 'positivo',
  sentimentScore: 82,
  topics: ['proposta'],
  urgency: 'media',
  customerSatisfaction: 80,
};

interface Capturas {
  sugestao: Record<string, unknown>[];
  enfileirado: Record<string, unknown>[];
  entrega: Record<string, unknown>[];
  analise: Record<string, unknown>[];
}

async function montarBackend(page: Page, sugestaoStatus = 200): Promise<Capturas> {
  const c: Capturas = { sugestao: [], enfileirado: [], entrega: [], analise: [] };
  let analiseGravada = false;

  await page.route(/\/rest\/v1\/contacts/, (route) => json(route, [CONTATO]));
  await page.route(/\/rest\/v1\/messages/, (route) => json(route, mensagens()));

  await page.route(/\/functions\/v1\/ai-suggest-reply/, (route) => {
    c.sugestao.push(route.request().postDataJSON() as Record<string, unknown>);
    if (sugestaoStatus !== 200) return json(route, { error: `falha simulada ${sugestaoStatus}` }, sugestaoStatus);
    return json(route, { suggestions: [{ type: 'direct', text: TEXTO_IA, emoji: '✅' }] });
  });
  await page.route(/\/rest\/v1\/rpc\/enqueue_outbound_message/, (route) => {
    c.enfileirado.push(route.request().postDataJSON() as Record<string, unknown>);
    return json(route, { id: MENSAGEM_ENFILEIRADA, status: 'queued', external_id: null });
  });
  await page.route(/\/functions\/v1\/message-delivery/, (route) => {
    c.entrega.push(route.request().postDataJSON() as Record<string, unknown>);
    return json(route, { messageId: MENSAGEM_ENFILEIRADA, status: 'sent' });
  });
  await page.route(/\/functions\/v1\/ai-conversation-analysis/, (route) => {
    c.analise.push(route.request().postDataJSON() as Record<string, unknown>);
    analiseGravada = true;
    return json(route, { status: 'ok', analysisId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', data: ANALISE });
  });
  // Histórico: vazio até a análise rodar; depois, a linha que a edge gravou.
  await page.route(/\/rest\/v1\/conversation_analyses/, (route) =>
    json(route, analiseGravada
      ? [{
          id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          contact_id: CONTATO_ID,
          analyzed_by: DONO,
          summary: ANALISE.summary,
          status: ANALISE.status,
          key_points: ANALISE.keyPoints,
          next_steps: ANALISE.nextSteps,
          sentiment: ANALISE.sentiment,
          sentiment_score: ANALISE.sentimentScore,
          topics: ANALISE.topics,
          urgency: ANALISE.urgency,
          customer_satisfaction: ANALISE.customerSatisfaction,
          message_count: 6,
          created_at: new Date().toISOString(),
        }]
      : []));
  return c;
}

/** Abre o Inbox e a conversa; tolera o watchdog de 8s do bootstrap com Vite frio. */
async function abrirConversa(page: Page): Promise<Locator> {
  const item = page.getByTestId('conversation-item').first();
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    await page.goto('/?view=inbox');
    try {
      await item.waitFor({ state: 'visible', timeout: 20_000 });
      break;
    } catch (erro) {
      if (tentativa === 3) throw erro;
    }
  }
  await item.click();
  const barra = page.getByRole('toolbar', { name: 'Barra de mensagem' });
  await expect(barra).toBeVisible({ timeout: 20_000 });
  return barra;
}

/** O botão de sugestão do COMPOSITOR fica no menu "Mais" da barra (há outro na aba IA). */
async function pedirSugestao(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Mais', exact: true }).first().click();
  await page.getByTitle('Sugestões de IA').click();
}

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1440, height: 900 } });

test.describe('IA-186 · percurso de IA no Inbox (backend mockado)', () => {
  test.setTimeout(120_000);
  let registro: Registro;

  test.beforeEach(async ({ page }) => {
    registro = { writesApp: [], mapbox: [], redeBarrada: [] };
    await bloquearRedeReal(page, registro);
    await mockAppShell(page, registro);
    await installFakeSession(page);
  });

  test.afterEach(() => {
    expect(registro.redeBarrada, 'nenhuma chamada pode escapar para o Supabase real').toEqual([]);
  });

  test('gerar → aplicar no compositor → enviar → analisar → ver no histórico', async ({ page }) => {
    const c = await montarBackend(page);
    const barra = await abrirConversa(page);
    const compositor = barra.getByRole('textbox');

    await pedirSugestao(page);
    await expect(page.getByText('Copilot IA')).toBeVisible();
    await page.getByText(TEXTO_IA).click();
    await expect(compositor).toHaveText(TEXTO_IA);
    expect(c.sugestao).toHaveLength(1);
    expect(c.sugestao[0].contactName).toBe(CONTATO.name);

    await barra.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect.poll(() => c.entrega.length).toBe(1);
    expect(c.enfileirado).toHaveLength(1);
    // A assinatura do atendente (recurso do compositor) vai na frente: o texto da IA
    // tem de chegar inteiro, no fim do conteúdo enfileirado.
    expect(String(c.enfileirado[0].p_content).endsWith(TEXTO_IA)).toBe(true);
    expect(c.enfileirado[0].p_contact_id).toBe(CONTATO_ID);
    expect(c.entrega[0].messageId).toBe(MENSAGEM_ENFILEIRADA);
    await expect(compositor).toHaveText('');

    // Análise da conversa (painel "Visão") e o resultado no Histórico.
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Visão' }).click();
    const visao = page.getByRole('dialog', { name: 'Visão' });
    await visao.getByRole('button', { name: /^Analisar/ }).click();
    await expect(visao.getByText('Reanalisar conversa')).toBeVisible();
    expect(c.analise).toHaveLength(1);
    expect(c.analise[0].contactId).toBe(CONTATO_ID);

    // 4ª aba = Histórico (as abas só têm ícone; o rótulo fica no tooltip).
    await visao.getByRole('tab').nth(3).click();
    const historico = visao.locator('[role="tabpanel"][id$="-content-historico"]');
    await expect(historico).toContainText(ANALISE.summary);
    await expect(historico).toContainText(`${ANALISE.sentimentScore}%`);
  });

  for (const status of [429, 500]) {
    test(`falha da IA (HTTP ${status}) avisa e não preenche nem envia nada`, async ({ page }) => {
      const c = await montarBackend(page, status);
      const barra = await abrirConversa(page);

      await pedirSugestao(page);
      await expect(page.getByText('Erro ao gerar sugestões', { exact: true })).toBeVisible();
      expect(c.sugestao).toHaveLength(1);
      await expect(page.getByText(TEXTO_IA)).toHaveCount(0);
      await expect(barra.getByRole('textbox')).toHaveText('');
      await expect(barra.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
      expect(c.enfileirado).toHaveLength(0);
      expect(c.entrega).toHaveLength(0);
    });
  }
});
