import { defineConfig, devices } from '@playwright/test';
import { usesExternalHttpsServer } from './e2e/auth-diagnostics';

// E87: quarentena formal. Schema em e2e/quarantine.js; a validacao da forma e a cobranca
// do prazo vivem em scripts/ci/check-quarantine.mjs.
// Um spec em quarentena NAO roda -- o comportamento real do Playwright e "did not run", que
// e o efeito equivalente ao `fixme` pedido no plano, sem editar o spec para silencia-lo
// (test.fixme() tocaria arquivos que nao sao da etapa e esconderia o motivo dentro do teste).
// Caminho relativo à raiz, como o testDir abaixo: o Playwright roda a partir da raiz do repo.
import { quarentena } from './e2e/quarantine.js';

function specsEmQuarentena(): string[] {
  return quarentena
    .map((i: { spec: unknown }) => i.spec)
    .filter((s: unknown): s is string => Boolean(s));
}

// E81 (G-05, docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01.md): os retries
// existem para absorver a instabilidade da REDE REAL -- o login
// (E2E_TEST_EMAIL/E2E_TEST_PASSWORD) e o backend de verdade. Por isso valem 2 APENAS
// nos projetos logados (o proprio `setup`, que faz o login, e os que declaram
// `dependencies: ['setup']` ou `storageState`). Os projetos deslogados usam backend
// mockado e deterministico: repetir ali so triplicaria o tempo da falha real e
// esconderia o defeito -- o `retries` global abaixo fica 0.
// A regra e travada por scripts/ci/playwright-config-e81.unit.mjs.
const RETRIES_LOGADOS = process.env.CI ? 2 : 0;

export default defineConfig({
  testDir: './e2e',
  // E87: specs em quarentena ficam fora da execucao.
  testIgnore: specsEmQuarentena(),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // E81: deslogado nao repete (ver RETRIES_LOGADOS no topo do arquivo).
  retries: 0,
  // GR-016: 2 workers em todos os ambientes (CI e local).
  workers: 2,
  reporter: 'html',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:5173',
    // E81: guarda o trace quando o teste FALHA (inclusive na 1a tentativa, que com o
    // `on-first-retry` ia embora sem deixar rastro se o retry passasse); nenhum spec
    // depende de video, entao gravar video so consumiria disco e upload do relatorio.
    trace: 'retain-on-failure',
    video: 'off',
  },
  // Screenshots de referência: caminho fixo pedido pela etapa 90 do
  // PLANO_CONTATOS_100_ETAPAS_2026-09-29 — `e2e/__screenshots__/contacts-*.png`
  // (o padrão do Playwright jogaria tudo em `<spec>.ts-snapshots/` com sufixo de
  // projeto). `{platform}` fica no nome de propósito: uma baseline gerada em
  // outro SO não pode ser comparada com o render do Linux do `e2e-logado.yml`.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}-{platform}{ext}',
  expect: {
    // Tolerância da etapa 90 (0,2%). `animations: disabled` congela CountUp,
    // pills de layoutId e transições antes da foto.
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' },
  },
  projects: [
    {
      // Casos Chromium deslogados: auth.spec.ts, tarefas-quadro.spec.ts,
      // dashboard-smoke.spec.ts (E46/DASH-094, sessão falsa + backend mockado) e
      // busca-global-paleta.spec.ts (Y09/Y10/Y12: installFakeSession + mockAppShell,
      // mesmo desenho deslogado — ver testIgnore de chromium-authenticated abaixo).
      // Tarefas usa sessão falsa e a guarda R1 exige coletor sem storageState
      // nem setup. Todos continuam executáveis no CI público sem credenciais.
      name: 'chromium',
      testMatch: [/auth\.spec\.ts/, /tarefas-quadro\.spec\.ts/, /dashboard-smoke\.spec\.ts/, /busca-global-paleta\.spec\.ts/, /pedidos-ao-abrir\.spec\.ts/, /rede-fechada\.spec\.ts/],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Tema e acessibilidade na tela deslogada: o teste precisa de navegador real (a
      // disputa é entre estilo INLINE no `<html>` e a classe `.high-contrast`) e não de
      // sessão — então roda no job de PR, sem `setup` e sem secrets.
      name: 'chromium-theme',
      testMatch: /theme-alto-contraste\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Login real (e2e/auth.setup.ts), executado só quando o projeto
      // "chromium-authenticated" ou "chromium-e2e-core" roda (via dependencies
      // abaixo) — nunca bloqueia o projeto "chromium" acima.
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      retries: RETRIES_LOGADOS,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // conversation.spec.ts / messaging.spec.ts: specs autenticados do
      // e2e-logado.yml. Projeto dedicado (em vez de rodar via path de arquivo
      // no CLI sob "chromium-authenticated") para que uma única invocação do
      // Playwright resolva "setup" sozinha via dependencies — ver e2e/README.md.
      name: 'chromium-e2e-core',
      testMatch: [/conversation\.spec\.ts/, /messaging\.spec\.ts/],
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // onboarding-dispensar.spec.ts — prova do duplo `dispensarOnboarding`
      // (e2e/fixtures/onboarding.ts, item 385/R2-INF-043). Sessão FALSA
      // (`installFakeSession`) + backend do app shell mockado e a rede real
      // barrada (`bloquearRedeReal`), mesmo padrão deslogado de
      // `chromium-mapa` e `chromium-a11y`: roda sem setup e sem secrets.
      name: 'chromium-onboarding-dispensar',
      testMatch: /onboarding-dispensar\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Y11 — telefonia: discador, ligar do painel do contato e estados sem provedor.
      // Sessão FALSA (`installFakeSession`) + backend mockado (`page.route`) + rede real
      // barrada (`bloquearRedeReal`, conferida no `afterEach` da spec): o MESMO padrão
      // deslogado de `chromium-mapa`/`chromium-onboarding-dispensar`, então roda sem
      // `setup` autenticado. Projeto DEDICADO (a spec nova não entra no projeto
      // catch-all, cujo `setup` faz login REAL). O `storageState` VAZIO fica explícito
      // aqui, e não herdado: nenhuma sessão salva pode alimentar esta spec.
      name: 'chromium-telefonia',
      testMatch: /telefonia\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
    {
      // TL-046/F87 — responsividade do Multiplix com sessão FALSA e edges mockadas.
      // Projeto DEDICADO: sem `setup` autenticado, sem sessão salva e com
      // `storageState` VAZIO explícito para nenhuma sessão persistida alimentar esta spec.
      name: 'chromium-multiplix-responsivo',
      testMatch: /multiplix-responsivo\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
    {
      // Demais specs assumem uma sessão já logada, produzida pelo projeto
      // "setup" e salva em e2e/.auth/user.json.
      // As specs do módulo MAPA (E71-E74) ficam de fora: usam sessão FALSA e não
      // podem depender do login real — ver o projeto `chromium-mapa` abaixo.
      name: 'chromium-authenticated',
      testIgnore: /auth\.spec\.ts|auth\.setup\.ts|conversation\.spec\.ts|messaging\.spec\.ts|location-picker\.spec\.ts|contact-address\.spec\.ts|contact-map-pin\.spec\.ts|contacts-snapshots\.spec\.ts|a11y-contraste\.spec\.ts|a11y-toque-44px\.spec\.ts|a11y-dashboard-abas\.spec\.ts|talkx-launch\.spec\.ts|talkx-visual\.spec\.ts|telefonia\.spec\.ts|tarefas-quadro\.spec\.ts|tarefas-linha-de-base\.spec\.ts|multiplix-responsivo\.spec\.ts|contatos-linha-de-base-jornada1\.spec\.ts|dashboard-smoke\.spec\.ts|busca-global-paleta\.spec\.ts|pedidos-ao-abrir\.spec\.ts|rede-fechada\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // Módulo MAPA (E71/E72 picker, E73 cadastro, E74 mapa com pino): sessão
      // FALSA injetada por `installFakeSession` (e2e/fixtures/talkx-demo.ts) com
      // REST/RPC do Supabase e a API da Mapbox 100% mockados — NÃO usam
      // E2E_TEST_EMAIL/E2E_TEST_PASSWORD nem o storageState do projeto "setup".
      // Projeto dedicado (mesmo padrão de `chromium-e2e-core` para
      // conversation/messaging e de `chromium-talkx-visual` para a régua visual)
      // para que as specs do mapa entrem EXPLICITAMENTE no `e2e-logado.yml` sem
      // arrastar a dependência do login real (etapa E75 do plano MAPA).
      name: 'chromium-mapa',
      testMatch: [/location-picker\.spec\.ts/, /contact-address\.spec\.ts/, /contact-map-pin\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], geolocation: { latitude: 0, longitude: 0 }, permissions: ['geolocation'] },
    },
    {
      // Etapa 90 do plano de Contatos: screenshots de referência com sessão FALSA e
      // backend mockado (sem setup, sem secrets) — roda no job E2E de PR do ci.yml.
      name: 'chromium-contacts-visual',
      testMatch: /contacts-snapshots\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Etapa 003 do PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS: linha de base visual do
      // módulo de Tarefas (Lista/Quadro/Agenda/QuickAdd/painel em 360/768/1280, claro e
      // escuro). Sessão FALSA (`installFakeSession`), `conversation_tasks` mockado em
      // memória com os dados da semente da etapa 004 e a rede real barrada — DESLOGADO:
      // sem `setup`, sem secrets e sem banco. O `storageState` VAZIO é explícito, para
      // nenhuma sessão salva alimentar esta régua.
      name: 'chromium-tarefas-linha-de-base',
      testMatch: /tarefas-linha-de-base\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
    {
      // CT-001 do PLANO_CONTATOS_POR_JORNADA: linha de base (cliques e segundos) de
      // Contatos até a conversa aberta. Sessão FALSA, backend mockado e rede real
      // barrada — DESLOGADO (sem `setup`, sem secrets). Só mede; não entra no job de PR.
      name: 'chromium-contatos-linha-de-base',
      testMatch: /contatos-linha-de-base-jornada1\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
    {
      // E98/a11y: axe-core na tela de contatos com sessao FALSA (installFakeSession)
      // e backend mockado — DESLOGADO (sem setup, sem secrets), mesmo padrao de
      // chromium-contacts-visual. Roda no job e2e do ci.yml.
      name: 'chromium-a11y',
      testMatch: /a11y-(contraste|config-admin|toque-44px|fab-cabecalho|telefonia|dashboard-abas)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // talkx.spec.ts on Chromium — cobertura focada do Talk X usada pelo
      // workflow e2e-talkx.yml (PR), espelhando firefox-talkx/webkit-talkx.
      // Reusa o storageState gerado pelo projeto "setup".
      name: 'chromium-talkx',
      testMatch: /talkx\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // talkx-visual.spec.ts — régua visual (X004): captura 1672×941, tema
      // escuro, com a sessão falsa + fixture de X003 (mockTalkXVisual). Roda
      // DESLOGADO (sem setup, sem secrets) no e2e-talkx.yml — a sessão é
      // injetada no localStorage pelo próprio spec.
      name: 'chromium-talkx-visual',
      testMatch: /talkx-visual\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1672, height: 941 },
        colorScheme: 'dark',
      },
    },
    {
      // talkx.spec.ts on Firefox — cross-browser coverage of the Talk X module.
      // Reuses the storageState generated by the "setup" project (auth cookies are
      // browser-agnostic; the same user.json works for all engine projects).
      name: 'firefox-talkx',
      testMatch: /talkx\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Firefox'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // talkx.spec.ts on WebKit (Safari engine) — cross-browser coverage of the
      // Talk X module. Uses the same storageState as the other auth projects.
      name: 'webkit-talkx',
      testMatch: /talkx\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Safari'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // talkx-launch.spec.ts (X034) — E2E de lançamento com o provedor FALSO:
      // sessão falsa (`installFakeSession`), `page.route` interceptando
      // `**/functions/v1/talkx-send` e as leituras por fixtures de
      // `e2e/fixtures/talkx-launch/`. DESLOGADO (sem setup, sem secrets) por isso
      // entra no e2e-talkx.yml (PR) — nenhuma mensagem real é enviada.
      name: 'chromium-talkx-launch',
      testMatch: /talkx-launch\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-email-navy',
      testMatch: /email-navy-visual\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1672, height: 941 },
        colorScheme: 'dark',
      },
    },
    {
      name: 'firefox-email-navy',
      testMatch: /email-navy-visual\.spec\.ts/,
      // O Firefox desta spec morria com `Page crashed` / `Target crashed` no runner:
      // 2 falhas numa execucao, 4 na seguinte, 6 na outra, sempre em testes
      // diferentes e so neste projeto (chromium-email-navy e webkit-email-navy
      // nunca falham). Nao e asserção: as mensagens sao crash do processo de
      // conteudo, e os `element(s) not found` vem da aba ja morta.
      // A spec e' pesada (app em tema escuro, 1280x900, screenshots fullPage) e o
      // Firefox a divide em varios processos de conteudo; com 2 workers no mesmo
      // runner de 2 nucleos, um deles e' derrubado por falta de memoria.
      // Um unico processo de conteudo elimina o filho que morre, sem afrouxar
      // nenhuma asserção: todo teste continua rodando e medindo o mesmo.
      // Restou 1 falha por execucao; o runner headless nao tem GPU, entao a
      // rasterizacao por software tira o WebRender/DMABUF do caminho em vez de
      // apostar que o processo de conteudo aguenta o pico.
      use: {
        ...devices['Desktop Firefox'],
        viewport: { width: 1280, height: 900 },
        colorScheme: 'dark',
        launchOptions: {
          firefoxUserPrefs: {
            'dom.ipc.processCount': 1,
            'browser.tabs.remote.autostart': false,
            'fission.autostart': false,
            'gfx.webrender.software': true,
            'gfx.webrender.all': false,
            'layers.acceleration.disabled': true,
          },
        },
      },
    },
    {
      name: 'webkit-email-navy',
      testMatch: /email-navy-visual\.spec\.ts/,
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 }, colorScheme: 'dark' },
    },
    {
      // auth.spec.ts on Firefox — cross-browser login UI coverage.
      // No dependencies, no storageState: runs without E2E_TEST_EMAIL/E2E_TEST_PASSWORD,
      // safe to include in ci.yml (PR checks cannot reference those secrets).
      name: 'firefox-auth',
      testMatch: /auth\.spec\.ts/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      // auth.spec.ts on WebKit (Safari engine) — cross-browser login UI coverage.
      // No dependencies, no storageState: safe to include in ci.yml.
      name: 'webkit-auth',
      testMatch: /auth\.spec\.ts/,
      use: { ...devices['Desktop Safari'] },
    },
    {
      // conversation.spec.ts / messaging.spec.ts on Firefox — cross-browser
      // coverage of the authenticated inbox. Reuses the storageState from setup.
      name: 'firefox-conversation',
      testMatch: [/conversation\.spec\.ts/, /messaging\.spec\.ts/],
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Firefox'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // conversation.spec.ts / messaging.spec.ts on WebKit (Safari engine) —
      // cross-browser coverage of the authenticated inbox.
      name: 'webkit-conversation',
      testMatch: [/conversation\.spec\.ts/, /messaging\.spec\.ts/],
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Safari'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // catalog.spec.ts (CT-82) no Firefox — paridade cross-browser do fluxo de
      // envio do catálogo (o aceite pede verde nos 3 browsers). O Chromium é
      // coberto pelo project `chromium-authenticated` (catch-all que já coleta
      // este spec); estes dois projects completam Firefox e WebKit. Reusa o
      // storageState do `setup` (sessão browser-agnostic).
      //
      // Só entram no `e2e-logado.yml` (login real) — NUNCA no `ci.yml`, que
      // lista explicitamente os projects deslogados.
      name: 'firefox-catalog',
      testMatch: /catalog\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Firefox'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // catalog.spec.ts (CT-82) no WebKit (Safari engine).
      name: 'webkit-catalog',
      testMatch: /catalog\.spec\.ts/,
      retries: RETRIES_LOGADOS,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Safari'],
        storageState: 'e2e/.auth/user.json',
      },
    },
    {
      // telefonia.spec.ts (T86) no Firefox — o aceite do item pede verde nos 3
      // browsers. Mesma receita do `chromium-telefonia` logo acima: sessão FALSA
      // (`installFakeSession`), backend mockado e rede real barrada — DESLOGADO
      // (sem `setup`, sem secrets), por isso entra no `e2e-logado.yml`.
      // O `storageState` VAZIO fica explícito: nenhuma sessão salva alimenta a spec.
      name: 'firefox-telefonia',
      testMatch: /telefonia\.spec\.ts/,
      use: { ...devices['Desktop Firefox'], storageState: { cookies: [], origins: [] } },
    },
    {
      // telefonia.spec.ts (T86) no WebKit (engine do Safari) — o terceiro browser do aceite.
      name: 'webkit-telefonia',
      testMatch: /telefonia\.spec\.ts/,
      use: { ...devices['Desktop Safari'], storageState: { cookies: [], origins: [] } },
    },
  ],
  webServer: (() => {
    // A porta vem do proprio ambiente quando PLAYWRIGHT_BASE_URL e' definida.
    // Sem isso, a suite e' fixa em 5173 e, com `reuseExistingServer` fora do CI,
    // ela ADOTA o dev server que estiver la -- inclusive o de outro chat, o que
    // fazia o e2e de um workspace exercitar o codigo de outro (medido 02/10).
    const alvo = process.env.PLAYWRIGHT_BASE_URL;
    // Projetos públicos podem usar um deployment HTTPS explícito sem subir Vite.
    // O setup autenticado tem sua própria guarda antes de ler credenciais.
    if (usesExternalHttpsServer(alvo)) return undefined;
    const url = alvo ?? 'http://127.0.0.1:5173';
    const porta = new URL(url).port || '5173';
    return {
      // O app de desenvolvimento usa 8080 por padrao; o E2E tem porta propria
      // para que a sonda do Playwright e o navegador exercitem o MESMO processo.
      // Fixture tests exercise both sides of the runtime kill switch.  This is
      // test-server-only; production still requires the build env and the
      // feature flag.  Without it, a complete CRM fixture can never reach the
      // panel and falsely validates only the disabled state.
      command: `VITE_A11Y_AUDIT_CONTINUO=off VITE_CRM_INTEGRATION_ENABLED=true bun run dev -- --host 127.0.0.1 --port ${porta} --strictPort`,
      url,
      env: {
        ...process.env,
        // O backend continua protegido pela flag runtime. O build E2E precisa
        // conter o caminho da integração para que specs possam exercitá-lo
        // com rotas locais determinísticas.
        VITE_CRM_INTEGRATION_ENABLED: process.env.VITE_CRM_INTEGRATION_ENABLED ?? 'true',
        // A auditoria continua do @axe-core/react do APP nao entra sob E2E. Ela
        // reaudita a arvore React a cada ciclo de render, no mesmo processo de
        // conteudo e no mesmo `window.axe` em que as specs rodam o axe delas.
        // Nenhuma cobertura se perde: quem AFIRMA acessibilidade sao as specs,
        // cada uma injetando o proprio axe.
        VITE_A11Y_AUDIT_CONTINUO: 'off',
      },
      // Fora do CI o desenvolvedor costuma ja' ter o dev server no ar: reusar
      // a propria porta e' o comportamento util. O que nao pode acontecer e'
      // olhar para uma porta que nao e' a sua -- e isso o `url` acima resolve.
      reuseExistingServer: !process.env.CI,
    };
  })(),
});
