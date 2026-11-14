import { test, expect, type Page } from '@playwright/test';
import {
  cleanupE2EDraftCampaigns,
  createE2ETalkXDraftName,
  E2E_TALKX_CONNECTION_LABEL,
  E2E_TALKX_SEGMENT_REGEX,
} from './fixtures/e2e-talkx';

const campaignDraftNames = new Set<string>();

// SidebarNavGroup defaults to closed (defaultOpen=false). Fresh auth storageState
// has no saved group-open state, so the group must be expanded before clicking
// any item inside "Automação & IA".
//
// The 1920×1080 viewport (configured with test.use below) renders the sidebar in
// full mode — no compact/icon layout, no pointer-event interception.
async function expandCampanhasGroup(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Menu de navegação principal' });
  const groupBtn = nav.getByRole('button', { name: /automação & ia/i }).first();
  if ((await groupBtn.getAttribute('aria-expanded')) === 'false') {
    await groupBtn.click();
  }
}

async function leaveWizardWithoutSaving(page: Page) {
  await page.getByRole('button', { name: 'Voltar', exact: true }).first().click();

  const overviewHeading = page.getByRole('heading', { name: 'Campanhas' });
  const unsavedHeading = page.getByRole('heading', { name: 'Você tem alterações não salvas' });
  await expect(overviewHeading.or(unsavedHeading)).toBeVisible();

  // O editor pode terminar de hidratar valores iniciais depois de abrir. Quando
  // isso acontece, a proteção de saída pede uma decisão explícita; estes testes
  // não criam campanha, então descartam o estado local em vez de gravar um draft.
  if (await unsavedHeading.isVisible()) {
    await page.getByRole('button', { name: 'Descartar rascunho' }).click();
  }
  await expect(overviewHeading).toBeVisible();
}

test.describe('Talk X module', () => {
  // Full-width viewport: sidebar renders in full mode (not compact/icon), eliminating
  // the pointer-event interception that required force: true at 1280×720.
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('campaigns overview renders after navigating from the sidebar', async ({ page }) => {
    await page.goto('/');
    await expandCampanhasGroup(page);
    await page
      .getByRole('navigation', { name: 'Menu de navegação principal' })
      .getByRole('button', { name: 'Campanhas', exact: true })
      .first()
      .click();

    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Visão geral' })).toHaveAttribute('data-state', 'active');
    // .first() because TalkXView and TalkXOverview both render a 'Nova campanha' button
    await expect(page.getByRole('button', { name: /nova campanha/i }).first()).toBeVisible();
  });

  test('new campaign wizard opens on the audience step', async ({ page }) => {
    await page.goto('/');
    await expandCampanhasGroup(page);
    await page
      .getByRole('navigation', { name: 'Menu de navegação principal' })
      .getByRole('button', { name: 'Campanhas', exact: true })
      .first()
      .click();

    // .first() because TalkXView and TalkXOverview both render a 'Nova campanha' button
    await page.getByRole('button', { name: /nova campanha/i }).first().click();
    await expect(page.getByRole('heading', { name: /nova campanha/i })).toBeVisible();

    // Do NOT fill the campaign name: useCampaignEditor's autosave timer fires
    // ~3 s after the field is touched, creating real draft records on every run
    // and retry. Advancing past step 1 also requires a seeded WhatsApp connection
    // + segment — not available as fixture data, so this test only verifies the
    // wizard renders and "Continuar" is present.
    await expect(page.getByRole('button', { name: /continuar/i })).toBeVisible();

    await leaveWizardWithoutSaving(page);
  });

  test('help screen opens, searches, reads an article and goes back', async ({ page }) => {
    await page.goto('/');
    await expandCampanhasGroup(page);
    await page
      .getByRole('navigation', { name: 'Menu de navegação principal' })
      .getByRole('button', { name: 'Campanhas', exact: true })
      .first()
      .click();

    // X189: o "?" do cabeçalho abre a tela da Ajuda (antes era um Dialog).
    await page.getByRole('button', { name: /ajuda/i }).click();
    await expect(page.getByRole('heading', { name: 'Ajuda do Talk X' })).toBeVisible();

    const busca = page.getByPlaceholder('O que você precisa de ajuda hoje?');
    await busca.fill('supressao');
    await expect(page.getByRole('option', { name: /supressão/i }).first()).toBeVisible();

    await page.getByRole('option', { name: /supressão/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Segmentos de contatos' })).toBeVisible();

    await page.getByRole('button', { name: /voltar à ajuda/i }).click();
    await expect(page.getByPlaceholder('O que você precisa de ajuda hoje?')).toBeVisible();
  });

  test('Cmd/Ctrl+K inside the help focuses the search and does not open the palette', async ({ page }) => {
    await page.goto('/?view=talkx&screen=help');

    const busca = page.getByPlaceholder('O que você precisa de ajuda hoje?');
    await expect(busca).toBeVisible();

    await page.keyboard.press('Control+k');
    await expect(busca).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Cmd/Ctrl+K outside the help still opens the command palette', async ({ page }) => {
    await page.goto('/?view=talkx');
    // O atalho global é registrado pelo shell depois da hidratação. Dispará-lo
    // logo após goto criava uma corrida no WebKit: a tecla chegava antes do
    // listener e o retry passava. A tela pronta é a pré-condição do atalho.
    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();

    await page.keyboard.press('Control+k');
    await expect(page.getByPlaceholder('Buscar ou digitar comando...')).toBeVisible();
  });

  test('segments and templates render via deep links', async ({ page }) => {
    // Após X007, "Segmentos" e "Templates" deixaram de ser abas (role=tab) e viraram
    // itens de menu ("Analytics ▾" / "Templates ▾"). Cada aba tem endereço próprio
    // (?tab=), que é o comportamento aceite da etapa — a régua visual (X004) navega assim.
    await page.goto('/?view=talkx&tab=segments');
    await expect(page.getByPlaceholder('Buscar segmentos…')).toBeVisible();

    await page.goto('/?view=talkx&tab=templates');
    await expect(page.getByPlaceholder('Buscar templates…')).toBeVisible();
  });

  test('reload on Segments tab preserves tab state (X052)', async ({ page }) => {
    await diagnosticoReload(page); // DIAGNÓSTICO TEMPORÁRIO — branch nunca mergeada
    // X052: ?tab= é o único dono do estado da aba.
    await page.goto('/?view=talkx&tab=segments');
    await expect(page.getByPlaceholder('Buscar segmentos…')).toBeVisible();

    await page.reload();

    await expect(page.getByPlaceholder('Buscar segmentos…')).toBeVisible();
    const url = new URL(page.url());
    expect(url.searchParams.get('tab')).toBe('segments');
  });

  test('wizard step 1 shows audience fields and stepper', async ({ page }) => {
    // Navigate directly via URL to the campaigns overview, bypassing sidebar clicks.
    // This exercises the deep-link routing path (?view=talkx) independently of the
    // sidebar-navigation tests above.
    await page.goto('/?view=talkx');
    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();

    // .first() because TalkXView and TalkXOverview both render a 'Nova campanha' button
    await page.getByRole('button', { name: /nova campanha/i }).first().click();
    await expect(page.getByRole('heading', { name: /nova campanha/i })).toBeVisible();

    // Step 1 label ("Público") is visible in the stepper
    await expect(page.getByText('Público').first()).toBeVisible();

    // Campaign name input is present and empty.
    // IMPORTANT: do NOT use fill() — useCampaignEditor autosave fires ~3 s after
    // first keystroke, creating real draft records on every CI run and retry.
    const nameInput = page.getByPlaceholder('Ex: Lançamento Linha Office');
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toHaveValue('');

    // Step 1 always shows "Continuar"
    await expect(page.getByRole('button', { name: /continuar/i })).toBeVisible();

    // Close the wizard via the header Voltar button (aria-label="Voltar", calls onClose).
    // On step 1 the footer Voltar is hidden (only shown when step > 1), so .first()
    // reliably targets the header button.
    await leaveWizardWithoutSaving(page);
  });

  test('wizard stepper shows all four steps and continuar is initially disabled', async ({ page }) => {
    await page.goto('/?view=talkx');
    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();

    // .first() because TalkXView and TalkXOverview both render a 'Nova campanha' button
    await page.getByRole('button', { name: /nova campanha/i }).first().click();
    await expect(page.getByRole('heading', { name: /nova campanha/i })).toBeVisible();

    // The stepper renders all four step labels simultaneously regardless of the current step.
    // STEPS in TalkXCampaignWizard.tsx: Público | Mensagem | Entrega | Revisão
    await expect(page.getByText('Público').first()).toBeVisible();
    await expect(page.getByText('Mensagem').first()).toBeVisible();
    await expect(page.getByText('Entrega').first()).toBeVisible();
    await expect(page.getByText('Revisão').first()).toBeVisible();

    // "Continuar" is disabled until canProceed[1] is satisfied:
    //   name.trim().length >= 3 && !!connectionId && (segmentId || selectedContacts.length > 0)
    // V25: o mínimo do nome subiu de "não vazio" para 3 caracteres (e o passo 1
    // passou a mostrar "O nome precisa de pelo menos 3 caracteres" com 1 ou 2).
    // The wizard starts with an empty form, so canProceed[1] is always false on open.
    // IMPORTANT: do NOT fill any field — useCampaignEditor autosave fires ~3 s after
    // the first keystroke and creates real draft records on every CI run.
    const continuar = page.getByRole('button', { name: /continuar/i });
    await expect(continuar).toBeVisible();
    await expect(continuar).toBeDisabled();

    await leaveWizardWithoutSaving(page);
  });

  test('wizard advances to step 2 (Mensagem) after filling step 1', async ({ page }, testInfo) => {
    // Navigate directly to campaigns overview via URL deep-link.
    await page.goto('/?view=talkx');

    // O parametro `view` so' e' aplicado depois que o SPA hidrata. Sem esperar o
    // shell, a assercao do titulo corre contra o boot -- e o Firefox, que hidrata
    // mais devagar, e' quem perde a corrida no CI (nao reproduzido localmente em
    // 3 execucoes em 02/10; endurecido pelo mecanismo, nao por timeout maior).
    await page.locator('#main-navigation').waitFor({ state: 'visible', timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();

    // .first() because TalkXView and TalkXOverview both render a 'Nova campanha' button.
    await page.getByRole('button', { name: /nova campanha/i }).first().click();
    await expect(page.getByRole('heading', { name: /nova campanha/i })).toBeVisible();

    // Step 1 — fill campaign name.
    // The name field must be non-empty for canProceed[1] to be satisfied.
    // NOTE: useCampaignEditor autosave fires ~3s after first keystroke.
    // Unique per CI execution + project + test, but stable across retries. This avoids
    // one browser project's afterAll deleting another project's in-flight draft.
    const campaignDraftName = createE2ETalkXDraftName(testInfo.project.name, testInfo.testId);
    campaignDraftNames.add(campaignDraftName);
    await page.getByPlaceholder('Ex: Lançamento Linha Office').fill(campaignDraftName);

    // Step 1 — select WhatsApp connection (fixture connection, may be disconnected).
    // StepAudience renders three comboboxes: index 0 = Objetivo, index 1 = Conexão
    // WhatsApp e, desde a V25, index 2 = Responsável. Os dois primeiros índices
    // seguem valendo — o campo novo entrou depois.
    // O trigger do Select de conexão agora tem aria-label="Conexão WhatsApp", então
    // miramos pelo nome (determinístico) em vez de .nth(1) — .nth(1) é ambíguo quando o
    // overview renderiza comboboxes atrás do wizard, e o Radix Select é flaky no WebKit
    // se o conteúdo do portal não é aguardado explicitamente.
    const connectionCombo = page.getByRole('combobox', { name: 'Conexão WhatsApp' });
    await connectionCombo.click();
    const connectionOption = page.getByRole('option', { name: E2E_TALKX_CONNECTION_LABEL });
    await expect(connectionOption).toBeVisible();
    await connectionOption.click();

    // Step 1 — select audience source "Segmento salvo" and pick the fixture segment.
    // The SourceCard is only clickable when segments.length > 0 (fixture segment is seeded).
    await page.getByRole('button', { name: /segmento salvo/i }).click();
    const segmentButton = page.getByRole('button', { name: E2E_TALKX_SEGMENT_REGEX });
    await expect(segmentButton).toBeVisible();
    await segmentButton.click();

    // canProceed[1]: name ✓, connectionId ✓, segmentId ✓ → "Continuar" becomes enabled.
    const continuar = page.getByRole('button', { name: /continuar/i });
    await expect(continuar).toBeEnabled();
    await continuar.click();

    // Prova do AVANÇO pela rota: TalkXView.writeWizardRoute grava o passo na URL
    // (?wizard=…&step=N) a cada requestStep do wizard (TalkXCampaignWizard.next →
    // requestStep → onRouteStepChange). O rótulo "Mensagem" do stepper NÃO serve de
    // prova: o stepper renderiza os 4 rótulos em qualquer passo (o spec "wizard
    // stepper shows all four steps" acima afirma isso no passo 1), então
    // `getByText('Mensagem')` ficava visível mesmo com o wizard parado no passo 1 —
    // a assertiva antiga passava sem provar o avanço.
    await expect(page).toHaveURL(/[?&]step=2(&|$)/);

    // Passo 2 na tela: o corpo do passo 2 (StepMessage) entrou e o campo de nome do
    // passo 1 saiu da árvore (TalkXCampaignWizard.tsx: `step === 1 && <StepAudience>`
    // / `step === 2 && <StepMessage>`).
    await expect(page.getByText('Escreva sua mensagem e personalize com variáveis.')).toBeVisible();
    await expect(page.getByPlaceholder('Ex: Lançamento Linha Office')).toBeHidden();

    // Close the wizard before cleanup. TL-138: com alteração pendente (nome,
    // conexão e segmento preenchidos) a saída para no aviso do kit; aqui o
    // teste descarta o que foi digitado e volta para a lista.
    await page.getByRole('button', { name: 'Voltar', exact: true }).first().click();
    await page.getByRole('button', { name: 'Descartar rascunho' }).click();
    await expect(page.getByRole('heading', { name: 'Campanhas' })).toBeVisible();
  });
});

// Remove only exact names registered by this worker's campaign test. Names are stable
// across retries and unique across projects, so parallel browsers cannot delete each
// other's in-flight draft. The fixture also filters by creator and draft status.
// try/finally ensures context.close() is called even if goto or cleanup throws.
test.afterAll(async ({ browser }) => {
  if (campaignDraftNames.size === 0) return;

  const context = await browser.newContext({
    storageState: 'e2e/.auth/user.json',
  });
  try {
    const page = await context.newPage();
    await page.goto('/');

    const cleanupErrors: string[] = [];
    for (const campaignDraftName of campaignDraftNames) {
      try {
        await cleanupE2EDraftCampaigns(page, campaignDraftName);
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : 'erro desconhecido');
      }
    }
    if (cleanupErrors.length > 0) {
      throw new Error(`Falha ao limpar ${cleanupErrors.length} draft(s) E2E: ${cleanupErrors.join('; ')}`);
    }
  } finally {
    await context.close();
  }
});

// DIAGNÓSTICO TEMPORÁRIO (branch claude/chore-diag-talkx-reload-*, nunca mergeada):
// repete goto+reload e registra quem interrompe o reload em firefox/webkit.
async function diagnosticoReload(page: Page): Promise<void> {
  test.setTimeout(600_000);
  const tag = `[diag-reload ${test.info().project.name}]`;
  let it = -1;
  let scriptsFalhos = 0;
  page.on('console', (m) => {
    const t = m.text();
    if (/chunk|vite|reload|dynamically imported|import|Failed to fetch|connection lost/i.test(t)) {
      console.log(tag, it, 'console', m.type(), t.slice(0, 300).replace(/\s+/g, ' '));
    }
  });
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log(tag, it, 'framenavigated', f.url()); });
  page.on('requestfailed', (r) => {
    const tipo = r.resourceType();
    if (tipo === 'document') console.log(tag, it, 'requestfailed document', r.url(), r.failure()?.errorText);
    else if (tipo === 'script') scriptsFalhos += 1;
  });
  page.on('response', (r) => {
    if (r.request().resourceType() === 'document') console.log(tag, it, 'doc', r.status(), r.url());
  });
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.startsWith('__zapp_chunk')) console.warn('[diag] chunk-reload setItem', k, v, new Error().stack?.split('\n').slice(1, 6).join(' | '));
      return original.call(this, k, v);
    };
  });
  for (it = 0; it < 20; it++) {
    scriptsFalhos = 0;
    await page.goto('/?view=talkx&tab=segments');
    await expect(page.getByPlaceholder('Buscar segmentos…')).toBeVisible();
    const t0 = Date.now();
    try {
      await page.reload();
      console.log(tag, it, 'reload ok', Date.now() - t0, 'ms');
    } catch (e) {
      console.log(tag, it, 'RELOAD FAIL', Date.now() - t0, 'ms', String(e).split('\n')[0]);
    }
    const n = await page.evaluate(() => sessionStorage.getItem('__zapp_chunk_reload_count')).catch(() => 'eval-fail');
    console.log(tag, it, 'chunk_reload_count', n, 'scripts_falhos', scriptsFalhos);
  }
}
