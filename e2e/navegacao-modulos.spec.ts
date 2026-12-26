import { test, expect, type APIRequestContext, type Page, type Request } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { PRODUCT_NAME } from '../src/lib/productName';
import { assertIsolatedFixtureEnvironment } from '../scripts/e2e-isolated/fixture-access.mjs';
import {
  observeIsolatedFunctionPosts, requireSipNotConfigured, requireDeviceResult,
  readIsolatedSessionIdentity, requireSessionAbsent, requireCanonicalSession,
  requireOwnedDevice, requireSameKnownSession, readBearerAccessToken,
  readLoginAccessToken, requireSyntheticUser, requireFreshAuthSession,
  type SessionIdentity,
} from './fixtures/function-completion';

/**
 * Y09 — Navegação por todos os módulos sem erro de console nem requisição falha.
 *
 * Abre CADA entrada MAPEADA que o papel do usuário sintético do conjunto local enxerga na
 * barra lateral — as 9 da navegação primária e 32 dos 34 itens mapeados das 6 seções
 * (Vendas & CRM, Automação & IA, Analytics, Conexões, Sistema e Em Desenvolvimento) — e prova, módulo a
 * módulo, que a tela monta de verdade: título do documento, tela própria do módulo
 * (nunca "Acesso restrito", nunca o esqueleto de carregamento preso, nunca tela em
 * branco) e nenhum erro de console, exceção ou resposta >= 400.
 * Dois dos 34 itens mapeados são admin-only — 'CRM 360°' (`src/services/navigation.service.ts:70`)
 * e 'Admin' (`:121`), ambos com `roles: ADMIN_ONLY` — e o usuário do seed é
 * supervisor: eles ficam FORA da varredura e a AUSÊNCIA é conferida de propósito
 * (`conferirEntradasForaDoPapel`), para o mapa de módulos não perder linhas em
 * silêncio.
 * Tarefas tem dois percursos, Lista e Quadro: 41 entradas únicas e 42 percursos.
 * Telefonia não está na navegação (Onda 0-T: item `voip` escondido); a tela segue
 * alcançável por `?view=voip` e é provada no teste isolado do motor SIP.
 * Meta CAPI e Calendário têm superfície de demonstração; esta prova não executa integrações externas.
 * Repete tudo no celular 390x844, pelo menu móvel. A busca global ("Buscar") entra
 * nas duas larguras.
 *
 * AUTENTICAÇÃO: sempre contra o banco LOCAL do conjunto do cartão — o wrapper
 * zapp-e2e-local entrega ao app a URL local (VITE_ZAPP_LOCAL_SUPABASE_URL) e o
 * usuário sintético do seed local (E2E_TEST_EMAIL/E2E_TEST_PASSWORD). A rodada
 * do agente roda por config local do cartão (em `.tmp/`), sem projeto
 * autenticado pré-salvo nem sessão salva do `setup`: se a sessão local já
 * estiver montada o app redireciona para o shell e a varredura segue daí; se não
 * estiver, o teste faz o próprio login pela tela. Em nenhum caminho se lê sessão
 * de produção, fixture real ou segredo externo (R1): o conjunto local prende o
 * DNS da produção e o zapp-db-guard confere o ambiente antes de rodar.
 *
 * A VARREDURA REPROVA por padrão. Só escapam as ocorrências de DUAS listas
 * explícitas e curtas, separadas de propósito, porque a natureza é diferente:
 *
 * 1) LACUNA DO CONJUNTO LOCAL — a lista LACUNAS_DO_CONJUNTO_LOCAL. São funções de
 *    ponta que precisam de segredo que só existe no projeto externo/produção (R1 e
 *    o HERMES-GUARD proíbem usar segredo real). Cada entrada é um endpoint EXATO com
 *    status e CORPO medidos na própria resposta (o espião de fetch abaixo lê o corpo
 *    real e o teste só tolera se casar com a assinatura declarada) e traz o log do
 *    runtime que prova a configuração ausente. Não há família de endpoint, prefixo
 *    nem regra por texto solto: endpoint novo, outro status ou outro corpo REPROVAM.
 *    NÃO existe entrada de curinga (`*`) — nem para falha de arranque do runtime do
 *    conjunto: "qualquer 503" aceitaria também o que estivesse por trás dele. A corrida
 *    de cache do runtime é removida ANTES de medir, por `aquecerRuntime` (abaixo), que
 *    REPROVA a função que não subir nem em chamada isolada.
 *
 * 2) DEFEITO DO PRODUTO — as listas DEFEITOS_DE_PRODUTO (resposta HTTP) e
 *    NINHOS_DE_PRODUTO (HTML aninhado). É bug do app, achado por esta varredura,
 *    com dono em outra área. Cada defeito tem um `test.fixme` próprio no fim do
 *    arquivo, com a reprodução de verdade (o corpo que roda vermelho hoje e passa
 *    quando o produto for corrigido) e a causa em arquivo:linha. No teste principal
 *    a ocorrência NÃO é engolida: sai no relatório da rodada (linha
 *    `[DEFEITOS DE PRODUTO]`, com módulo + sintoma + nome do fixme) e a varredura
 *    REPROVA se a assinatura não for exatamente a medida (outro status, outro corpo,
 *    ou outro par de tags aninhadas) — e reprova qualquer outro console.error ou
 *    resposta >= 400 que não esteja em nenhuma das listas.
 *
 * A lista de módulos e os títulos esperados são DADOS DO TESTE: vieram do cartão
 * Y09 e das entradas que a barra lateral mostra. Nada é lido do código do produto.
 */

interface ItemNav {
  /** identificador da view no app */
  id: string;
  /** rótulo exato da entrada na barra lateral (o nome acessível do botão) */
  label: string;
  /** Percurso de Tarefas: mesmo menu/título, superfícies Lista e Quadro distintas. */
  modo?: 'Lista' | 'Quadro';
  /**
   * Selo textual da entrada na barra lateral DESKTOP. O selo entra no nome
   * acessível do botão — `Multiplix (novo)`, contrato de
   * `src/components/layout/SidebarNavItem.tsx` (`accessibleLabel`) travado em
   * `src/components/layout/__tests__/Sidebar.test.tsx`. O menu móvel não pinta o
   * selo: lá o nome continua sendo só o `label`.
   */
  selo?: string;
  /**
   * Entrada que a barra lateral só mostra para ADMINISTRADOR
   * (`src/services/navigation.service.ts`: `crm360` na linha 70 e `admin` na 121,
   * os dois com `roles: ADMIN_ONLY`). O usuário sintético do conjunto local é
   * SUPERVISOR, então ela NÃO entra na varredura: entra na conferência de ausência
   * (`conferirEntradasForaDoPapel`).
   */
  somenteAdmin?: boolean;
}

interface SecaoNav {
  label: string;
  itens: ItemNav[];
}

const PRIMARIOS: ItemNav[] = [
  { id: 'inbox', label: 'Chat' },
  { id: 'team-chat', label: 'Teams' },
  { id: 'email-chat', label: 'Email' },
  { id: 'contacts', label: 'Contatos' },
  { id: 'multiplix', label: 'Multiplix', selo: 'NOVO' },
  { id: 'catalog', label: 'Catálogo' },
  { id: 'tasks', label: 'Tarefas', modo: 'Quadro' },
  { id: 'tasks', label: 'Tarefas', modo: 'Lista' },
  { id: 'achievements', label: 'Conquistas' },
  { id: 'dashboard', label: 'Dashboard' },
];

const SECOES: SecaoNav[] = [
  {
    label: 'Vendas & CRM',
    itens: [
      { id: 'crm360', label: 'CRM 360°', somenteAdmin: true },
      { id: 'wallet', label: 'Carteira' },
      { id: 'queues', label: 'Filas' },
      { id: 'schedule', label: 'Agendamentos' },
      { id: 'groups', label: 'Grupos' },
    ],
  },
  {
    label: 'Automação & IA',
    itens: [
      { id: 'talkx', label: 'Campanhas' },
      { id: 'chatbot', label: 'Chatbot' },
      { id: 'automations', label: 'Automações' },
      { id: 'wa-flows', label: 'WhatsApp Flows' },
      { id: 'knowledge', label: 'Base de Conhecimento' },
      { id: 'churn', label: 'Previsão Churn' },
      { id: 'ticket-classifier', label: 'Classificador IA' },
      { id: 'wa-templates', label: 'Templates WA' },
    ],
  },
  {
    label: 'Analytics',
    itens: [
      { id: 'reports', label: 'Relatórios' },
      { id: 'warroom', label: 'War Room' },
      { id: 'sentiment', label: 'Sentimento' },
      { id: 'nps', label: 'NPS' },
      { id: 'sla', label: 'SLA' },
    ],
  },
  {
    label: 'Conexões',
    itens: [
      { id: 'connections', label: 'Conexões' },
      { id: 'integrations', label: 'Integrações' },
      { id: 'omni-inbox', label: 'Omnichannel' },
      { id: 'gmail', label: 'Gmail' },
      { id: 'omnichannel', label: 'Canais Omnichannel' },
    ],
  },
  {
    label: 'Sistema',
    itens: [
      { id: 'agents', label: 'Equipe' },
      { id: 'security', label: 'Segurança' },
      { id: 'privacy', label: 'LGPD' },
      { id: 'supervisao', label: 'Supervisão' },
      { id: 'admin', label: 'Admin', somenteAdmin: true },
      { id: 'search-insights', label: 'Insights de Busca' },
      { id: 'themes', label: 'Skins' },
      { id: 'docs', label: 'Documentação' },
      { id: 'settings', label: 'Configurações' },
    ],
  },
  {
    label: 'Em Desenvolvimento',
    itens: [
      { id: 'meta-capi', label: 'Meta CAPI' },
      { id: 'google-calendar', label: 'Calendário' },
    ],
  },
];

/**
 * Sufixo do título da aba em cada módulo (`<Módulo> | <produto>`).
 * Vem da MESMA constante do app (`src/lib/productName.ts`) usado por
 * `useDocumentTitle`: o nome do produto tem uma fonte só — era no literal solto
 * daqui que a varredura continuaria exigindo "WhatsApp Omnichannel" enquanto a
 * aba já dizia outra coisa.
 */
const TITULO_BASE = PRODUCT_NAME;
// Só o começo do texto: os exemplos e o atalho no fim do campo podem mudar.
const PLACEHOLDER_BUSCA = /^Buscar ou digitar comando/;
const MENU_DESKTOP = 'Menu de navegação principal';
const MENU_CELULAR = 'Menu de navegação';
const NAV_INFERIOR = 'Navegação principal';

/* -------------------------------------------------------------------------- */
/* Lista 1 — LACUNA DO CONJUNTO LOCAL (endpoint exato + status + corpo medido) */
/* -------------------------------------------------------------------------- */

interface LacunaLocal {
  /** caminho EXATO da função de ponta (sem host, sem query e sem curinga) */
  caminho: string;
  status: number;
  /** sintoma MEDIDO no conjunto local, em uma linha, para o relatório da rodada */
  sintoma: string;
  /** assinatura do corpo: o teste só tolera se o corpo MEDIDO contiver uma delas */
  corpos: string[];
  /** prova da configuração ausente (log do runtime do conjunto local) */
  log: string;
  /** onde a resposta é produzida no código da função */
  fonte: string;
}

/**
 * As 6 entradas abaixo são tudo que o conjunto local não consegue servir por falta de
 * segredo/configuração externa ou por estado de ambiente — e cada uma é conferível:
 * o corpo da resposta casa a assinatura declarada e o log do runtime mostra a causa.
 * (`docker logs <container>-functions | grep -i "not configured"`)
 *
 *   get-sip-password      503  {"error":"SIP não configurado","code":"SIP_NOT_CONFIGURED"}
 *                              log: {"fn":"get-sip-password","msg":"SIP_PASSWORD is not configured"}
 *   get-sip-password      401  {"error":"Invalid or expired token"} (e "Missing Authorization
 *                              bearer token" / "Authentication failed") — o conjunto local não
 *                              mantém a sessão de auth da edge; o token expira/invalida
 *   detect-new-device     500  {"error":"Internal server error"}
 *                              log: {"level":"error","source":"edge","status":500,...}
 *                              (a detecção de novo device falha no boot do conjunto local)
 *   promogifts-catalog    503  {"error":"External DB not configured","code":"CATALOG_NOT_CONFIGURED"}
 *                              (o banco externo do catálogo vive no projeto externo)
 *   multiplix-audience    503  {"error":"Internal server error"}
 *                              log: {"source":"edge","status":503,"msg":"Multiplix audience is not configured"}
 *                              (a função não sobe sem a ponte Singu: EXTERNAL_SUPABASE_URL/
 *                               EXTERNAL_SUPABASE_SERVICE_ROLE_KEY)
 *   gmail-oauth           500  Internal Server Error
 *                              log: Error: GOOGLE_CLIENT_ID is not configured
 *
 * Qualquer outra resposta — outro endpoint, outro status, corpo fora da assinatura —
 * REPROVA. Nada aqui é "5xx de edge" nem "família de endpoints".
 */
const LACUNAS_DO_CONJUNTO_LOCAL: LacunaLocal[] = [
  {
    caminho: '/functions/v1/get-sip-password',
    status: 503,
    sintoma: 'Telefonia: a função exige SIP_PASSWORD do projeto externo e devolve 503 SIP_NOT_CONFIGURED',
    corpos: ['"error":"SIP não configurado","code":"SIP_NOT_CONFIGURED"'],
    log: '{"level":"error","fn":"get-sip-password","msg":"SIP_PASSWORD is not configured"}',
    fonte: 'supabase/functions/get-sip-password/index.ts:53-58',
  },
  {
      caminho: '/functions/v1/get-sip-password',
      status: 401,
      sintoma: 'Telefonia: o conjunto local não mantém a sessão de auth da edge e o token expira/invalida (401)',
      corpos: [
        '"error":"Missing Authorization bearer token"',
        '"error":"Invalid or expired token"',
        '"error":"Authentication failed"',
      ],
      log: 'o conjunto local não mantém a sessão de auth da edge; o token expira/invalida',
      fonte: 'supabase/functions/_shared/validation.ts:506,526,530 (requireAuth)',
    },
    {
      caminho: '/functions/v1/detect-new-device',
      status: 500,
      sintoma: 'Device: a detecção de novo device falha no boot do conjunto local e devolve 500 Internal server error',
      corpos: ['"error":"Internal server error"'],
      log: '{"level":"error","source":"edge","status":500,"msg":"..."} (falha no boot do conjunto local)',
      fonte: 'supabase/functions/detect-new-device/index.ts:382 (internalErrorResponse)',
    },
    {
      caminho: '/functions/v1/promogifts-catalog',
    status: 503,
    sintoma: 'Catálogo: a função depende do banco externo do catálogo e devolve 503 CATALOG_NOT_CONFIGURED',
    corpos: ['"error":"External DB not configured","code":"CATALOG_NOT_CONFIGURED"'],
    log: 'o conjunto local não tem o banco externo do catálogo (external DB not configured)',
    fonte: 'supabase/functions/promogifts-catalog/index.ts:335-336',
  },
  {
    caminho: '/functions/v1/multiplix-audience',
    status: 503,
    sintoma: 'Multiplix: a função não sobe sem a ponte Singu do projeto externo e devolve 503 Internal server error',
    corpos: ['"error":"Internal server error"'],
    log: '{"level":"error","source":"edge","status":503,"msg":"Multiplix audience is not configured"}',
    fonte: 'supabase/functions/multiplix-audience/index.ts:375,397',
  },
  {
    caminho: '/functions/v1/gmail-oauth',
    status: 500,
    sintoma: 'Gmail: a função exige GOOGLE_CLIENT_ID/OAuth do projeto externo e devolve 500 Internal Server Error',
    corpos: ['Internal Server Error'],
    log: 'Error: GOOGLE_CLIENT_ID is not configured',
    fonte: 'supabase/functions/gmail-oauth/index.ts:303',
  },
];

/* -------------------------------------------------------------------------- */
/* Lista 2 — DEFEITO DO PRODUTO (bug do app, com dono e test.fixme próprio)    */
/* -------------------------------------------------------------------------- */

interface DefeitoDeProduto {
  /** sintoma curto, com o módulo, para o relatório da rodada */
  sintoma: string;
  /** dono do conserto (o relatório aponta a área) */
  area: string;
  /** título EXATO do test.fixme que reproduz o defeito (no fim do arquivo) */
  fixme: string;
  /** caminho + status + assinatura de corpo medida */
  caminho: string;
  status: number;
  corpos: string[];
}

/**
 * Defeitos de RESPOSTA (HTTP) medidos pela varredura. Cada um tem um `test.fixme`
 * que o reproduz com passos reais. Nenhum é tolerado em silêncio: a ocorrência sai
 * no relatório da rodada com módulo, sintoma, área e o nome do fixme — e a varredura
 * REPROVA se o status ou o corpo não forem exatamente os medidos aqui.
 */
const DEFEITOS_DE_PRODUTO: DefeitoDeProduto[] = [];

interface NinhoDeProduto {
  /** tag que CONTÉM (o React acusa "X dentro de X" / "X não pode conter X") */
  ancestral: string;
  /** tag CONTIDA */
  descendente: string;
  /** onde foi medido */
  onde: string;
  /** dono do conserto */
  area: string;
  /** título EXATO do test.fixme que reproduz o defeito (no fim do arquivo) */
  fixme: string;
}

/**
 * Defeitos de HTML ANINHADO medidos pela varredura. O React emite o par de tags de
 * duas formas — `In HTML, <div> cannot be a descendant of <p>.` (com a pilha de
 * componentes) e `<p> cannot contain a nested <div>.` — e as duas trazem os dois
 * nomes de tag; `parAninhamento` lê os DOIS formatos e só aceita o par exato
 * declarado aqui. As três regressões históricas agora estão ativas e a lista
 * está vazia: qualquer recorrência ou par novo REPROVA.
 */
const NINHOS_DE_PRODUTO: NinhoDeProduto[] = [];

interface OcorrenciaTolerada {
  /** lista de origem: lacuna do conjunto local ou defeito do produto */
  origem: 'lacuna' | 'defeito';
  /** por que escapou (texto com a assinatura MEDIDA) */
  motivo: string;
}

/** Espiona o fetch da página para ler status e corpo exatos das edge functions. */
async function espionarLacunas(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const alvo = /\/functions\/v1\/[a-z0-9-]+(\?|$)/;
    const janela = window as unknown as { __lacunasLocais?: { url: string; status: number; corpo: string }[] };
    const original = window.fetch;
    window.fetch = async (...args: Parameters<typeof window.fetch>) => {
      const resposta = await original(...args);
      try {
        const entrada = args[0];
        const url = typeof entrada === 'string' ? entrada : entrada instanceof Request ? entrada.url : String(entrada);
        if (alvo.test(url)) {
          const corpo = await resposta.clone().text();
          janela.__lacunasLocais = janela.__lacunasLocais ?? [];
          janela.__lacunasLocais.push({
            url: url.split('?')[0], // sem query: casa com o que o teste vê
            status: resposta.status,
            corpo: corpo.replace(/\s+/g, ' ').slice(0, 200),
          });
        }
      } catch {
        // corpo ilegível: a falha dessa resposta segue reprovando
      }
      return resposta;
    };
  });
}

interface MedidaResposta {
  url: string;
  status: number;
  corpo: string;
}

async function lacunasMedidas(page: Page): Promise<MedidaResposta[]> {
  return page.evaluate(
    () =>
      (window as unknown as { __lacunasLocais?: { url: string; status: number; corpo: string }[] }).__lacunasLocais ??
      [],
  );
}

/** Caminho da função de ponta (host/porta podem diferir entre app e resposta). */
function caminhoDaFuncao(url: string): string {
  return (url.match(/\/functions\/v1\/[^/?#]+/) ?? [url])[0];
}

/** Corpo casando alguma assinatura declarada (comparação no texto medido). */
function corpoCasa(corpo: string, assinaturas: string[]): boolean {
  return assinaturas.some((a) => corpo.includes(a));
}

/**
 * Confere uma resposta >= 400 contra as duas listas. Devolve `undefined` quando ela
 * não pertence a nenhuma — e aí ela REPROVA.
 */
function respostaTolerada(medida: MedidaResposta): OcorrenciaTolerada | undefined {
  const caminho = caminhoDaFuncao(medida.url);

  const lacuna = LACUNAS_DO_CONJUNTO_LOCAL.find(
    (l) =>
      l.caminho === caminho &&
      l.status === medida.status &&
      corpoCasa(medida.corpo, l.corpos),
  );
  if (lacuna) {
    return {
      origem: 'lacuna',
      motivo: `lacuna do conjunto local (${lacuna.sintoma}) — ${lacuna.log}; ${lacuna.fonte} — corpo medido: ${medida.corpo}`,
    };
  }

  const defeito = DEFEITOS_DE_PRODUTO.find(
    (d) => d.caminho === caminho && d.status === medida.status && corpoCasa(medida.corpo, d.corpos),
  );
  if (defeito) {
    return {
      origem: 'defeito',
      motivo: `DEFEITO DO PRODUTO (${defeito.area}): ${defeito.sintoma} → test.fixme "${defeito.fixme}" — corpo medido: ${medida.corpo}`,
    };
  }

  return undefined;
}

/**
 * Lê o par de tags de um aviso de aninhamento do React nos DOIS formatos medidos:
 *   `In HTML, %s cannot be a descendant of <%s>.\nThis will cause a hydration error.%s <div> p ...`
 *   `<%s> cannot contain a nested %s.\nSee this log for the ancestor stack trace. p <div>`
 * (o texto do console traz a mensagem de formato e, em seguida, os argumentos: a tag
 * com colchetes é sempre a CONTIDA e a sem colchetes é a que CONTÉM.)
 */
function parAninhamento(texto: string): { ancestral: string; descendente: string } | undefined {
  const descendente = texto.match(
    /^In HTML, %s cannot be a descendant of <%s>\.\s*This will cause a hydration error\.%s <([a-z0-9]+)> ([a-z0-9]+)/i,
  );
  if (descendente) return { descendente: descendente[1].toLowerCase(), ancestral: descendente[2].toLowerCase() };

  const contido = texto.match(
    /^<%s> cannot contain a nested %s\.\s*See this log for the ancestor stack trace\. ([a-z0-9]+) <([a-z0-9]+)>/i,
  );
  if (contido) return { ancestral: contido[1].toLowerCase(), descendente: contido[2].toLowerCase() };

  return undefined;
}

/**
 * Confere um erro de console contra a lista de HTML aninhado. Devolve `undefined`
 * quando o par de tags não é um dos medidos (inclusive quando a mensagem é de
 * aninhamento mas o par é novo) — e aí REPROVA.
 */
function consoleEDefeito(texto: string): NinhoDeProduto | undefined {
  const par = parAninhamento(texto);
  if (!par) return undefined;
  return NINHOS_DE_PRODUTO.find((n) => n.ancestral === par.ancestral && n.descendente === par.descendente);
}

/* -------------------------------------------------------------------------- */
/* Tráfego e ruído                                                             */
/* -------------------------------------------------------------------------- */

type TipoRuido = 'console' | 'pageerror' | 'resposta';

interface Ocorrencia {
  tipo: TipoRuido;
  texto: string;
  /**
   * URL onde a ocorrência nasceu. Na resposta ela sai do próprio texto; no
   * console.error a URL NÃO está no texto — vem da localização da mensagem
   * (`msg.location().url`), e é isso que permite casar a sombra do console com a
   * resposta EXATA que a produziu (endpoint + status), em vez de com o status solto.
   */
  url?: string;
  /**
   * Texto complementar de uma mensagem de console escrita com substituição (`%s`):
   * o `msg.text()` do Playwright entrega o FORMATO, não os argumentos, então o
   * relato dizia "component (`%s`)" sem nomear o culpado (foi o que aconteceu com
   * o aviso de setState no render, medido em 12/12). Aqui ficam os argumentos
   * já resolvidos, curtos e legíveis, para o veredito nomear a peça.
   */
  detalhe?: string;
  /** argumentos ainda sendo lidos; `julgar` espera antes de relatar */
  detalhePendente?: Promise<string | undefined>;
  /** prova da tolerância: só entra aqui com status e corpo medidos na resposta */
  tolerada?: OcorrenciaTolerada;
}

interface Trafego {
  ruido: Ocorrencia[];
  /** URLs que responderam (qualquer status) nesta sessão */
  responderam: Set<string>;
  /** requisições que o navegador cancelou: não houve resposta nenhuma */
  canceladas: { metodo: string; url: string; motivo: string }[];
}

/**
 * Texto de uma ocorrência de RESPOSTA, exatamente como o relatório e o julgamento o
 * leem (`<status> <método> <url>`). A varredura e o bloco de guarda usam ESTA função —
 * se o formato mudar, os testes de guarda caem junto, em vez de conferir uma cópia.
 */
function textoDaResposta(status: number, metodo: string, url: string): string {
  return `${status} ${metodo} ${url}`;
}

function observar(page: Page): Trafego {
  const trafego: Trafego = { ruido: [], responderam: new Set(), canceladas: [] };

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const localizacao = msg.location();
    const url = localizacao.url ? localizacao.url.split('?')[0] : undefined;
    const ocorrencia: Ocorrencia = { tipo: 'console', texto: msg.text(), ...(url ? { url } : {}) };
    // `console.error('... %s ...', a, b)` sai com o FORMATO no texto: os nomes
    // vivem nos argumentos. Sem eles, o relato de um aviso como o "Cannot update
    // a component while rendering a different component" (12/12) não diz QUAL
    // par de peças disparou e o culpado fica por descobrir a cada rodada.
    if (ocorrencia.texto.includes('%s') && msg.args().length > 0) {
      ocorrencia.detalhePendente = Promise.all(msg.args().map((arg) => arg.jsonValue().catch(() => undefined)))
        .then((valores) => {
          const legiveis = valores.filter((valor): valor is string => typeof valor === 'string' && valor.length > 0);
          return legiveis.length > 0 ? legiveis.join(' › ').slice(0, 160) : undefined;
        })
        .catch(() => undefined);
    }
    trafego.ruido.push(ocorrencia);
  });
  page.on('pageerror', (err) => {
    trafego.ruido.push({ tipo: 'pageerror', texto: err.message });
  });
  page.on('response', (response) => {
    trafego.responderam.add(response.url());
    if (response.status() < 400) return;
    if (response.url().includes('/functions/v1/')) {
      void response
        .text()
        .then((corpo) =>
          process.stdout.write(
            `[MEDIDA] ${response.status()} ${response.url().split('?')[0]} :: ${corpo.replace(/\s+/g, ' ').slice(0, 160)}\n`,
          ),
        )
        .catch(() => undefined);
    }
    trafego.ruido.push({
      tipo: 'resposta',
      texto: textoDaResposta(response.status(), response.request().method(), response.url()),
    });
  });
  page.on('requestfailed', (request) => {
    trafego.canceladas.push({
      metodo: request.method(),
      url: request.url(),
      motivo: request.failure()?.errorText ?? 'sem motivo',
    });
  });

  return trafego;
}

function statusDaOcorrencia(texto: string): number {
  return Number((texto.match(/^(\d{3})\b/) ?? texto.match(/status of (\d{3})/) ?? [])[1]);
}

/** Agrupa por tipo + início do texto, para o relato caber na tela. */
function resumir(
  itens: { tipo?: string; texto?: string; motivo?: string; url?: string; metodo?: string; detalhe?: string }[],
): string[] {
  const contagem = new Map<string, number>();
  for (const item of itens) {
    const texto = item.texto ?? `${item.metodo} ${item.url} — ${item.motivo}`;
    const detalhe = item.detalhe ? ` ‹${item.detalhe}›` : '';
    const chave = `${item.tipo ?? 'cancelada'} :: ${texto.replace(/[?&][^ ]*/g, '').slice(0, 140)}${detalhe}`;
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  return Array.from(contagem.entries())
    .sort()
    .map(([chave, n]) => `${n}× ${chave}`);
}

/**
 * Espera (com teto curto) a PROVA MEDIDA daquela resposta entrar na lista da página.
 * O espião lê o corpo da resposta de forma assíncrona, então a resposta pode entrar
 * na lista de ruído antes de o corpo estar legível — sem esta espera a tolerância
 * dependia de sorte de tempo (flaky medido na 2ª rodada de 07/10, num 500 de
 * gmail-oauth). Só espera o que o espião registra (funções de ponta): resposta de
 * outro caminho não tem corpo para esperar. Sem prova depois do teto, REPROVA.
 */
async function esperarMedidaDaResposta(page: Page, ocorrencia: Ocorrencia, todas: Ocorrencia[]): Promise<void> {
  const url = urlDaOcorrencia(ocorrencia);
  const status = statusDaOcorrencia(ocorrencia.texto);
  if (!url || !status || !url.includes('/functions/v1/')) return;

  const indice = indiceDaRespostaNaChave(ocorrencia, todas);
  if (indice < 0) return;

  await page
    .waitForFunction(
      ({ alvo, alvoStatus, alvoIndice }: { alvo: string; alvoStatus: number; alvoIndice: number }) => {
        const lista =
          (window as unknown as { __lacunasLocais?: { url: string; status: number; corpo: string }[] })
            .__lacunasLocais ?? [];
        const medidasDaResposta = lista.filter(
          (m) => m.url.includes(alvo) && m.status === alvoStatus && m.corpo.length > 0,
        );
        return medidasDaResposta.length > alvoIndice;
      },
      { alvo: caminhoDaFuncao(url), alvoStatus: status, alvoIndice: indice },
      { timeout: 5_000 },
    )
    .catch(() => undefined);
}

/**
 * Separa o que REPROVA do que já está justificado nas duas listas.
 *
 * - resposta >= 400: só escapa com CORPO e status medidos na própria sessão, casando
 *   uma entrada de LACUNAS_DO_CONJUNTO_LOCAL ou de DEFEITOS_DE_PRODUTO;
 * - console.error: só escapa quando é a sombra de uma resposta já justificada com o
 *   MESMO caminho de função e o MESMO status ("Failed to load resource ... status of N",
 *   com a URL na localização da mensagem) ou quando o par de tags aninhadas casa um
 *   defeito de NINHOS_DE_PRODUTO já registrado em test.fixme;
 * - qualquer outra coisa (exceção, erro de console sem resposta justificada por trás,
 *   4xx de validação, endpoint novo, par de tags novo) entra em `reprovam`.
 */
async function julgar(
  page: Page,
  trafego: Trafego,
  desde: number,
): Promise<{ reprovam: Ocorrencia[]; lacunas: Ocorrencia[]; defeitos: Ocorrencia[] }> {
  const fatia = trafego.ruido.slice(desde);

  // A prova medida de cada resposta da janela precisa estar legível antes do veredito.
  for (const ocorrencia of fatia) {
    if (ocorrencia.tipo !== 'resposta') continue;
    await esperarMedidaDaResposta(page, ocorrencia, trafego.ruido);
  }

  const medidas = await lacunasMedidas(page);
  const resultado = classificar(fatia, medidas, respostasJustificadas(trafego.ruido, medidas), trafego.ruido);
  // Os argumentos da mensagem são lidos de forma assíncrona; o veredito já está
  // fechado, então só o RELATO espera por eles (nunca o julgamento).
  for (const ocorrencia of [...resultado.reprovam, ...resultado.lacunas, ...resultado.defeitos]) {
    if (!ocorrencia.detalhePendente) continue;
    const detalhe = await ocorrencia.detalhePendente;
    ocorrencia.detalhePendente = undefined;
    if (detalhe) ocorrencia.detalhe = detalhe;
  }
  return resultado;
}

/** URL da ocorrência: do próprio texto (resposta) ou da localização da mensagem (console). */
function urlDaOcorrencia(ocorrencia: Ocorrencia): string {
  const bruta = ocorrencia.url ?? ((ocorrencia.texto.match(/https?:\/\/\S+/) ?? [''])[0]);
  return bruta.split('?')[0];
}

function chaveBaseDaResposta(url: string, status: number): string {
  return `${caminhoDaFuncao(url)}#${status}`;
}

/** Índice (0-based) da resposta dentro das ocorrências do mesmo caminho#status. */
function indiceDaRespostaNaChave(ocorrencia: Ocorrencia, todas: Ocorrencia[]): number {
  if (ocorrencia.tipo !== 'resposta') return -1;
  const status = statusDaOcorrencia(ocorrencia.texto);
  const url = urlDaOcorrencia(ocorrencia);
  if (!status || !url) return -1;
  const chave = chaveBaseDaResposta(url, status);
  let indice = 0;
  for (const item of todas) {
    if (item.tipo !== 'resposta') continue;
    const itemStatus = statusDaOcorrencia(item.texto);
    const itemUrl = urlDaOcorrencia(item);
    if (!itemStatus || !itemUrl || chaveBaseDaResposta(itemUrl, itemStatus) !== chave) continue;
    if (item === ocorrencia) return indice;
    indice += 1;
  }
  return -1;
}

function chaveDaResposta(ocorrencia: Ocorrencia, todas: Ocorrencia[]): string | undefined {
  if (ocorrencia.tipo !== 'resposta') return undefined;
  const status = statusDaOcorrencia(ocorrencia.texto);
  const url = urlDaOcorrencia(ocorrencia);
  const indice = indiceDaRespostaNaChave(ocorrencia, todas);
  if (!status || !url || indice < 0) return undefined;
  return `${chaveBaseDaResposta(url, status)}#${indice}`;
}

/**
 * Amarra cada resposta à sua própria medida: a n-ésima resposta de um mesmo
 * caminho#status consome a n-ésima medida daquele caminho#status. Assim uma medida
 * válida anterior não justifica uma ocorrência posterior com corpo diferente.
 */
function medidasPorOcorrencia(todas: Ocorrencia[], medidas: MedidaResposta[]): Map<Ocorrencia, MedidaResposta> {
  const porChave = new Map<string, MedidaResposta[]>();
  for (const medida of medidas) {
    const chave = chaveBaseDaResposta(medida.url, medida.status);
    porChave.set(chave, [...(porChave.get(chave) ?? []), medida]);
  }

  const consumidas = new Map<string, number>();
  const porOcorrencia = new Map<Ocorrencia, MedidaResposta>();
  for (const ocorrencia of todas) {
    if (ocorrencia.tipo !== 'resposta') continue;
    const status = statusDaOcorrencia(ocorrencia.texto);
    const url = urlDaOcorrencia(ocorrencia);
    if (!status || !url) continue;
    const chave = chaveBaseDaResposta(url, status);
    const indice = consumidas.get(chave) ?? 0;
    consumidas.set(chave, indice + 1);
    const medida = porChave.get(chave)?.[indice];
    if (medida) porOcorrencia.set(ocorrencia, medida);
  }
  return porOcorrencia;
}

/**
 * Ocorrências de resposta que a sessão já justificou com a medida da própria
 * ocorrência (corpo da n-ésima medida casando a assinatura declarada). É esta
 * chave com índice que autoriza a sombra de console; status solto NÃO autoriza.
 */
function respostasJustificadas(ruido: Ocorrencia[], medidas: MedidaResposta[]): Set<string> {
  const chaves = new Set<string>();
  const porOcorrencia = medidasPorOcorrencia(ruido, medidas);
  for (const ocorrencia of ruido) {
    if (ocorrencia.tipo !== 'resposta') continue;
    const medida = porOcorrencia.get(ocorrencia);
    const chave = chaveDaResposta(ocorrencia, ruido);
    if (medida && chave && respostaTolerada(medida)) chaves.add(chave);
  }
  return chaves;
}

/**
 * Julga uma janela de ruído contra as duas listas. É PURA (não toca no navegador) de
 * propósito: o bloco "Guarda da varredura", no fim do arquivo, chama esta mesma função
 * com ruído sintético para provar que endpoint novo, status diferente, corpo fora da
 * assinatura e console sem resposta justificada REPROVAM.
 */
function classificar(
  fatia: Ocorrencia[],
  medidas: MedidaResposta[],
  justificadasDaSessao: Set<string>,
  /** lista COMPLETA da sessão: é nela que a sombra procura a resposta que a precedeu */
  todas: Ocorrencia[] = fatia,
): { reprovam: Ocorrencia[]; lacunas: Ocorrencia[]; defeitos: Ocorrencia[] } {
  const lacunas: Ocorrencia[] = [];
  const defeitos: Ocorrencia[] = [];
  const justificadas = new Set(justificadasDaSessao);
  const pendentes = new Set<Ocorrencia>();
  const medidaDaOcorrencia = medidasPorOcorrencia(todas, medidas);

  for (const ocorrencia of fatia) {
    if (ocorrencia.tipo !== 'resposta') {
      pendentes.add(ocorrencia);
      continue;
    }
    const medida = medidaDaOcorrencia.get(ocorrencia);
    const tolerada = medida ? respostaTolerada(medida) : undefined;

    if (tolerada) {
      ocorrencia.tolerada = tolerada;
      const chave = chaveDaResposta(ocorrencia, todas);
      if (chave) justificadas.add(chave);
      (tolerada.origem === 'lacuna' ? lacunas : defeitos).push(ocorrencia);
    } else {
      pendentes.add(ocorrencia);
    }
  }

  const reprovam: Ocorrencia[] = [];
  for (const ocorrencia of Array.from(pendentes)) {
    // Sombra de console: o navegador escreve "Failed to load resource: the server
    // responded with a status of N" e põe a URL na LOCALIZAÇÃO da mensagem, não no
    // texto. Só escapa a sombra do MESMO caminho de função com o MESMO status de uma
    // resposta já justificada e medida; console.error de outra URL, sem URL, ou de um
    // status que aquele caminho não produziu REPROVA.
    const chave = ocorrencia.tipo === 'console' ? chaveDaSombra(ocorrencia, todas) : undefined;
    if (chave && justificadas.has(chave)) {
      ocorrencia.tolerada = {
        origem: 'lacuna',
        motivo: `sombra de console da resposta já medida e justificada (${chave})`,
      };
      lacunas.push(ocorrencia);
      continue;
    }
    const defeito = ocorrencia.tipo === 'console' ? consoleEDefeito(ocorrencia.texto) : undefined;
    if (defeito) {
      ocorrencia.tolerada = {
        origem: 'defeito',
        motivo: `DEFEITO DO PRODUTO (${defeito.area}): HTML aninhado <${defeito.descendente}> dentro de <${defeito.ancestral}> em ${defeito.onde} → test.fixme "${defeito.fixme}"`,
      };
      defeitos.push(ocorrencia);
      continue;
    }
    reprovam.push(ocorrencia);
  }

  return { reprovam, lacunas, defeitos };
}

/**
 * Chave `caminho EXATO da função#status` da sombra de console.
 *
 * O console.error de recurso ("Failed to load resource ... the server responded with a
 * status of N") NÃO traz a URL no texto. `observar` grava a localização da
 * mensagem quando o navegador informa uma URL; se ela não apontar uma função de
 * ponta (medido na rodada local de 08/10: a sombra do 500 de `gmail-oauth` caiu
 * na tela de Contatos), a URL vem da RESPOSTA que produziu a sombra — o evento de
 * resposta imediatamente anterior, na mesma sessão, com aquele status. Sem uma
 * resposta anterior correspondente e já justificada pela própria medida, não há
 * sombra: REPROVA.
 */
function chaveDaSombra(ocorrencia: Ocorrencia, todas: Ocorrencia[]): string | undefined {
  const status = statusDaOcorrencia(ocorrencia.texto);
  if (!status) return undefined;

  const indice = todas.indexOf(ocorrencia);
  if (indice < 0) return undefined;

  const caminhoDaLocalizacao = ocorrencia.url?.includes('/functions/v1/')
    ? caminhoDaFuncao(ocorrencia.url)
    : undefined;

  for (let i = indice - 1; i >= 0; i -= 1) {
    const anterior = todas[i];
    if (anterior.tipo !== 'resposta') continue;
    if (statusDaOcorrencia(anterior.texto) !== status) continue;
    const url = urlDaOcorrencia(anterior);
    if (!url.includes('/functions/v1/')) return undefined;
    if (caminhoDaLocalizacao && caminhoDaFuncao(url) !== caminhoDaLocalizacao) continue;
    return chaveDaResposta(anterior, todas);
  }
  return undefined;
}

/** Linha de relatório por ocorrência, com o módulo onde ela apareceu. */
function relatar(onde: string, itens: Ocorrencia[]): string[] {
  return itens.map((i) => `${onde}: ${i.texto.replace(/\s+/g, ' ').slice(0, 180)} — ${i.tolerada?.motivo}`);
}

interface CancelamentoLocal {
  metodo: string;
  url: string;
  motivo: string;
  sintoma: string;
}

/**
 * Cancelamentos do CONJUNTO LOCAL, exatos e medidos. Não são HTTP >= 400 do app:
 * o navegador bloqueia o script de debug do Speed Insights por ORB antes de haver
 * resposta, porque a rodada local não roda dentro da infraestrutura da Vercel.
 * Desde o #2713 (46a025733) o navegador do conjunto isolado roda em rede só-loopback
 * (network-proof: loopback_only=true): os dois únicos hosts externos do boot — o
 * Speed Insights (src/lib/speed-insights.ts) e a folha de fontes do index.html —
 * caem com net::ERR_INTERNET_DISCONNECTED (medido no run 43252583272, celular).
 * Qualquer outro script, URL ou motivo continua reprovando.
 */
const URL_FONTES_INDEX_HTML =
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@200..800&family=Outfit:wght@100..900&family=JetBrains+Mono:wght@400;500&display=swap';

const CANCELAMENTOS_DO_CONJUNTO_LOCAL: CancelamentoLocal[] = [
  {
    metodo: 'GET',
    url: 'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js',
    motivo: 'net::ERR_BLOCKED_BY_ORB',
    sintoma: 'Speed Insights debug externo é bloqueado por ORB no navegador local antes de responder',
  },
  {
    metodo: 'GET',
    url: 'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js',
    motivo: 'net::ERR_INTERNET_DISCONNECTED',
    sintoma: 'Speed Insights debug externo não sai da rede só-loopback do conjunto isolado',
  },
  {
    metodo: 'GET',
    url: URL_FONTES_INDEX_HTML,
    motivo: 'net::ERR_INTERNET_DISCONNECTED',
    sintoma: 'folha de fontes do index.html não sai da rede só-loopback do conjunto isolado',
  },
];

function cancelamentoLocalJustificado(cancelada: Trafego['canceladas'][number]): boolean {
  return CANCELAMENTOS_DO_CONJUNTO_LOCAL.some(
    (c) => c.metodo === cancelada.metodo && c.url === cancelada.url && c.motivo === cancelada.motivo,
  );
}

/**
 * Cancelamento de requisição pelo PRÓPRIO app só é aceitável com prova de que
 * aquela mesma URL respondeu (com qualquer status) na sequência: o React
 * StrictMode (ligado em main.tsx, E38) monta os efeitos duas vezes em
 * desenvolvimento, então a primeira rajada de contagens é cancelada e a segunda
 * responde. Cancelamento sem essa prova continua reprovando — salvo a lista curta
 * e exata de lacunas do conjunto local acima, que não é resposta HTTP do produto.
 */
function canceladasSemProva(trafego: Trafego): Trafego['canceladas'] {
  return trafego.canceladas.filter((c) => !trafego.responderam.has(c.url) && !cancelamentoLocalJustificado(c));
}

/* -------------------------------------------------------------------------- */
/* Conferência da tela de um módulo                                            */
/* -------------------------------------------------------------------------- */

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Seleciona uma superfície real de Tarefas depois do clique no menu, sem retry. */
async function abrirModoTarefas(page: Page, item: ItemNav): Promise<void> {
  if (!item.modo) return;
  await expect(page, 'o modo de Tarefas exige a URL canônica').toHaveURL((url) => url.searchParams.get('view') === 'tasks');
  const principal = page.getByRole('main');
  await expect(principal.getByRole('heading', { name: 'Tarefas', exact: true })).toBeVisible();
  const modos = principal.getByTestId('tasks-mode');
  await expect(modos).toBeVisible();
  const botao = modos.getByRole('button', { name: item.modo, exact: true });
  await botao.click();
  await expect(botao).toHaveAttribute('aria-pressed', 'true');
  await expect(modos).toHaveAttribute('data-mode', item.modo === 'Quadro' ? 'board' : 'list');
  if (item.modo === 'Quadro') {
    await expect(principal.getByTestId('board-track'), 'a superfície Quadro não montou').toBeVisible();
  } else {
    await expect(principal.getByTestId('board-track'), 'a Lista ainda mostra o Quadro anterior').toHaveCount(0);
    const secoes = principal.getByRole('button', { name: /^(Atrasadas|Hoje|Amanhã|Próximas|Sem prazo|Concluídas \(7 dias\))\s*\d+$/ });
    const conteudo = secoes.or(principal.getByTestId('tasks-empty-filter')).or(principal.getByText('Nada por aqui', { exact: true }));
    await expect(conteudo.first(), 'a Lista não montou seções nem estado vazio').toBeVisible();
  }
}

/** Superfícies das quatro entradas acrescentadas ao mapa; sem ações de integração. */
async function conferirSuperficieAdicionada(page: Page, item: ItemNav): Promise<void> {
  if (!['supervisao', 'search-insights', 'meta-capi', 'google-calendar'].includes(item.id)) return;
  await expect(page, 'a entrada adicional exige sua URL canônica').toHaveURL((url) => url.searchParams.get('view') === item.id);
  const principal = page.getByRole('main');

  if (item.id === 'supervisao') {
    await expect(principal.getByRole('heading', { name: 'Supervisão', exact: true })).toBeVisible();
    const abas = principal.getByRole('tablist');
    for (const name of ['Filas', 'Copiloto IA', 'Sala de Crise', 'Playbooks', 'Treinamento']) {
      await expect(abas.getByRole('tab', { name, exact: true })).toBeVisible();
    }
    await expect(abas.getByRole('tab', { name: 'Filas', exact: true })).toHaveAttribute('aria-selected', 'true');
  } else if (item.id === 'search-insights') {
    await expect(principal.getByRole('heading', { name: 'Insights de Busca', exact: true })).toBeVisible();
    await expect(principal.getByRole('combobox', { name: 'Período', exact: true })).toBeVisible();
    await expect(principal.getByRole('button', { name: 'Atualizar insights de busca', exact: true })).toBeVisible();
    const tabelaPronta = principal.getByText('Cliques por tipo de resultado', { exact: true });
    const carregando = principal.locator('[aria-busy="true"]');
    await expect(tabelaPronta.or(carregando)).toBeVisible();
    await expect(principal.getByRole('alert')).toHaveCount(0);
  } else if (item.id === 'meta-capi') {
    await expect(principal.getByRole('heading', { name: 'Meta Conversions API', exact: true })).toBeVisible();
    await expect(principal.getByText('Funcionalidade em demonstração', { exact: true })).toBeVisible();
    const configurar = principal.getByRole('button', { name: 'Configurar', exact: true });
    await expect(configurar).toBeVisible();
    await expect(configurar).toBeDisabled();
    const recentes = principal.getByRole('heading', { name: 'Eventos Recentes', exact: true });
    await expect(recentes).toBeVisible();
    const eventos = recentes.locator('..');
    await expect(eventos.getByText('Nenhum evento registrado', { exact: true })
      .or(eventos.getByText('Pendente', { exact: true }))
      .or(eventos.getByText('Enviado', { exact: true })).first()).toBeVisible();
    await expect(principal.getByText('Não foi possível carregar os eventos', { exact: true })).toHaveCount(0);
  } else {
    await expect(principal.getByRole('heading', { name: 'Google Calendar', exact: true })).toBeVisible();
    await expect(principal.getByText('Funcionalidade em demonstração', { exact: true })).toBeVisible();
    await expect(principal.getByText('Desconectado', { exact: true })).toBeVisible();
    const conectar = principal.getByRole('button', { name: 'Conectar Google Calendar', exact: true });
    await expect(conectar).toBeVisible();
    await expect(conectar).toBeDisabled();
  }
}

async function conferirModulo(page: Page, item: ItemNav, onde: string): Promise<void> {
  await expect(page, `${onde}: título do documento do módulo`).toHaveTitle(
    new RegExp(`^${escaparRegex(item.label)} \\| ${escaparRegex(TITULO_BASE)}$`),
  );

  const principal = page.getByRole('main');
  await expect(principal, `${onde}: região principal não ficou visível`).toBeVisible();

  // A tela de bloqueio do ViewRouter tem título próprio: "Acesso restrito" à vista
  // é acesso negado, e não módulo ausente — as duas coisas ficam distinguíveis.
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
    `${onde}: caiu na tela de acesso restrito`,
  ).toHaveCount(0);

  // Esqueleto de carregamento preso = módulo que não montou.
  await expect(
    page.getByRole('status', { name: 'Carregando módulo' }),
    `${onde}: ficou preso no esqueleto de carregamento`,
  ).toHaveCount(0);

  // A view pode chegar antes dos dados: espera ela SAIR do esqueleto de
  // carregamento e produzir texto. Tela em branco de verdade (nenhum texto no
  // teto) continua reprovando — o que muda é só a espera, não o critério.
  await expect
    .poll(async () => (await principal.innerText()).trim().length, {
      message: `${onde}: renderizou tela em branco`,
      timeout: 45_000,
    })
    .toBeGreaterThan(30);
}

/* -------------------------------------------------------------------------- */
/* Sessão e navegação                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Shell autenticado em qualquer largura: no desktop a barra lateral
 * (#main-navigation); no celular a navegação inferior (ou o cabeçalho, se a
 * navegação inferior ainda não montou).
 */
function shellAutenticado(page: Page) {
  return page
    .locator('#main-navigation')
    .or(page.getByRole('navigation', { name: NAV_INFERIOR }))
    .or(page.getByRole('button', { name: 'Abrir menu' }))
    .first();
}

/**
 * Deixa a sessão do banco local montada: aproveita o shell do conjunto local já
 * montado ou faz o login pela tela, com o usuário sintético do seed. Não depende
 * de projeto autenticado pré-salvo nem de sessão salva do `setup` quando executado por agente.
 */
async function entrar(page: Page): Promise<void> {
  // Tetos explícitos: sob carga alta o dev server demora a servir o bundle e um
  // clique sem teto pendura o teste inteiro (já aconteceu com 900 s).
  await page.goto('/auth', { timeout: 90_000, waitUntil: 'domcontentloaded' });

  // Espera o app DECIDIR a sessão, e só aceita um desfecho que se SUSTENTE.
  // Quem já tem sessão é redirecionado de /auth para o shell, e a tela de login
  // aparece por uma piscada antes do redirect (medido em 08/10 no conjunto
  // t-a0ace86a: a aba "Entrar" nasce e some em ~400 ms nas duas larguras).
  // Decidir por essa piscada levava o teste a clicar num elemento que já não
  // existia — 90 s de espera e varredura vermelha no desktop e no celular.
  //   shell autenticado visível  ⇒ segue sem tocar na tela de login;
  //   tela de login visível por ESTABILIDADE_MS seguidos ⇒ é ela que vale.
  const shell = shellAutenticado(page);
  const abaEntrar = page.getByRole('tab', { name: /^entrar$/i }).first();
  const ESTABILIDADE_MS = 1_500;
  const limite = Date.now() + 120_000;
  let loginDesde: number | undefined;
  let tela: 'shell' | 'login' | undefined;

  while (!tela && Date.now() < limite) {
    if (await shell.isVisible().catch(() => false)) {
      tela = 'shell';
      break;
    }
    if (await abaEntrar.isVisible().catch(() => false)) {
      loginDesde = loginDesde ?? Date.now();
      if (Date.now() - loginDesde >= ESTABILIDADE_MS) tela = 'login';
    } else {
      loginDesde = undefined;
    }
    await page.waitForTimeout(200);
  }

  if (tela === 'shell') return;
  if (tela !== 'login') {
    throw new Error(
      'nem o shell autenticado nem a tela de login ficaram de pé (banco local do conjunto do cartão)',
    );
  }

  const email = process.env.E2E_TEST_EMAIL;
  const senha = process.env.E2E_TEST_PASSWORD;
  if (!email || !senha) {
    throw new Error(
      'E2E_TEST_EMAIL/E2E_TEST_PASSWORD não estão definidas e não há sessão montada. Rode pelo ' +
        'wrapper do banco local: zapp-e2e-local <cópia> <conjunto> (ele injeta o usuário do seed local).',
    );
  }

  const teto = { timeout: 90_000 };
  await abaEntrar.click(teto);
  await page.getByRole('textbox', { name: /e-?mail/i }).fill(email, teto);
  await page.locator('input[type="password"]').fill(senha, teto);
  await page.getByRole('button', { name: /^entrar$/i }).click(teto);

  if (!(await shell.isVisible().catch(() => false))) {
    await shell.waitFor({ state: 'visible', timeout: 45_000 }).catch(() => undefined);
  }
  if (await shell.isVisible().catch(() => false)) return;

  const visivel = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  throw new Error(`login local não concluiu (banco local do conjunto). Tela: ${visivel.slice(0, 400)}`);
}

/**
 * Fecha o que a aplicação põe por cima da navegação, do jeito que um usuário
 * faria, e registra no relato:
 *  - o aviso de 2FA do admin (MfaAdminNudge, `z-[80]`, fixo no rodapé): no
 *    celular ele cobre a navegação inferior inteira e dura 24 h, então o teste
 *    o dispensa pelo botão próprio;
 *  - os toasts (Sonner), que também interceptam o clique.
 * Sem espera fixa: o teste falha se o aviso não sair da tela.
 */
async function limparAvisos(page: Page, etapa: string): Promise<void> {
  // Os toasts vêm PRIMEIRO: eles ficam por cima do aviso de 2FA e engolem o
  // clique (o aviso fica no rodapé, colado na navegação inferior do celular).
  const avisos = page.locator('[data-sonner-toast][data-visible="true"]');
  if ((await avisos.count()) > 0) {
    const textos: string[] = [];
    for (const aviso of await avisos.all()) {
      textos.push((await aviso.innerText().catch(() => '')).replace(/\s+/g, ' ').trim());
      const fechar = aviso.locator('[data-close-button]');
      if (await fechar.isVisible().catch(() => false)) {
        await fechar.click({ force: true }).catch(() => undefined);
      }
    }
    console.warn(`[AVISO] ${etapa}: ${textos.filter(Boolean).join(' | ') || '(sem texto)'}`);
    await expect(avisos, `${etapa}: aviso não saiu da tela`).toHaveCount(0, { timeout: 15_000 });
  }

  // Faixa de WhatsApp desconectado (EvolutionDisconnectBanner): `fixed top-0
  // z-[90]` — no celular ela cobre o cabeçalho e o botão de busca global. O
  // fechamento é estado do componente, então basta uma vez por sessão.
  const faixa = page
    .getByRole('region', { name: 'Status das conexões do WhatsApp' })
    .getByRole('button', { name: 'Fechar alerta' })
    .first();
  if (await faixa.isVisible().catch(() => false)) {
    await faixa.click({ force: true }).catch(() => undefined);
    if (await faixa.isVisible().catch(() => false)) {
      await faixa.evaluate((el) => (el as HTMLElement).click()).catch(() => undefined);
    }
    console.warn(`[AVISO] ${etapa}: faixa de WhatsApp desconectado fechada (cobre o topo no celular)`);
  }

  const nudge = page.getByRole('button', { name: 'Dispensar por 24 horas' }).first();
  if (!(await nudge.isVisible().catch(() => false))) return;

  await nudge.click({ force: true }).catch(() => undefined);
  if (await nudge.isVisible().catch(() => false)) {
    // Ainda coberto: dispara o clique direto no elemento (mesma ação do usuário
    // — o handler é o do próprio botão —, sem depender do hit-test do navegador).
    await nudge.evaluate((el) => (el as HTMLElement).click()).catch(() => undefined);
    console.warn(
      `[AVISO PERSISTENTE] ${etapa}: dispensa do 2FA precisou de clique direto (botão do rodapé coberto por outro aviso)`,
    );
  }
  await expect(nudge, `${etapa}: o aviso de 2FA continuou na tela`).toBeHidden({ timeout: 15_000 });
  console.warn(`[AVISO PERSISTENTE] ${etapa}: aviso de 2FA do admin dispensado (cobre a navegação inferior no celular)`);
}

/** Abre o app já logado, com a barra lateral mostrando rótulos. */
async function abrirApp(page: Page): Promise<void> {
  // A barra lateral nasce RECOLHIDA (useSidebarCollapse: sem valor gravado =>
  // recolhida). Aqui os rótulos precisam estar visíveis — preferência de
  // interface do usuário, gravada antes de o app montar.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('zapp-sidebar-collapsed', 'false');
    } catch {
      /* sem localStorage: a espera pelo shell falha e o motivo fica claro */
    }
  });
  await espionarLacunas(page);
  await entrar(page);
  await expect(shellAutenticado(page), 'shell autenticado não apareceu').toBeVisible();
  await limparAvisos(page, 'entrada');
}

async function abrirSecaoDesktop(page: Page, secao: string): Promise<void> {
  const gatilho = page.getByRole('button', { name: `${secao} — expandir`, exact: true });
  if (await gatilho.isVisible().catch(() => false)) {
    await gatilho.click();
    await expect(page.getByRole('button', { name: `${secao} — recolher`, exact: true })).toBeVisible();
  }
}

async function clicarDesktop(page: Page, item: ItemNav): Promise<void> {
  const nav = page.getByRole('navigation', { name: MENU_DESKTOP });
  const nome = item.selo ? `${item.label} (${item.selo.toLocaleLowerCase('pt-BR')})` : item.label;
  const botao = nav.getByRole('button', { name: nome, exact: true }).first();
  // Teto curto e mensagem própria: sem ele, uma entrada ausente pendurava o
  // clique até o teto do TESTE (22 min) com só o locator no log.
  await expect(botao, `a entrada "${nome}" não está na barra lateral`).toBeVisible({ timeout: 10_000 });
  await botao.click({ timeout: 10_000 });
  await expect(
    botao,
    `a entrada "${item.label}" da barra lateral não virou a view ativa`,
  ).toHaveAttribute('aria-current', 'page');
}

/**
 * Abre o menu móvel pela navegação inferior e escolhe o módulo. O clique é
 * repetido quando um aviso da aplicação cobre o botão no meio do caminho — é o
 * comportamento do próprio app, não um defeito do teste.
 */
async function clicarMobile(page: Page, item: ItemNav, aoAbrirMenu?: () => Promise<void>): Promise<void> {
  const menu = page.getByRole('dialog', { name: MENU_CELULAR });
  const mais = page.getByRole('navigation', { name: NAV_INFERIOR }).getByRole('button', { name: 'Mais' });
  let ultimoErro: unknown;

  for (let tentativa = 1; tentativa <= 3; tentativa += 1) {
    try {
      await limparAvisos(page, `celular/${item.label}`);
      await mais.click({ timeout: 10_000 });
      await expect(menu, 'o menu móvel não abriu').toBeVisible({ timeout: 10_000 });
      if (aoAbrirMenu) await aoAbrirMenu();
      await menu.getByRole('button', { name: item.label, exact: true }).first().click({ timeout: 10_000 });
      await expect(menu, 'o menu móvel não fechou depois de escolher o módulo').toBeHidden({
        timeout: 10_000,
      });
      return;
    } catch (erro) {
      ultimoErro = erro;
      await page.keyboard.press('Escape').catch(() => undefined);
    }
  }

  throw ultimoErro instanceof Error
    ? ultimoErro
    : new Error(`não consegui abrir "${item.label}" pelo menu móvel`);
}

/* -------------------------------------------------------------------------- */
/* Estabilização do runtime de Edge do conjunto local                          */
/* -------------------------------------------------------------------------- */

/**
 * Aquece o runtime de Edge do conjunto local, UMA função de ponta por vez, e
 * REPROVA se alguma não arrancar nem em chamada isolada.
 *
 * POR QUE EXISTE (medido em 07/10 no conjunto local): o contêiner de functions
 * nasce com o cache Deno vazio e monta o grafo de dependências de cada função na
 * primeira chamada. Quando o app dispara VÁRIAS funções em paralelo no arranque,
 * o desempacotamento do mesmo pacote npm (@types/node) corre duas vezes ao mesmo
 * tempo e uma delas morre com `File exists (os error 17)`; o runtime responde
 * 503 {"code":"BOOT_ERROR",...} para aquela chamada, sem defeito de produto
 * nenhum por trás (log do contêiner de functions do conjunto local).
 *
 * ISTO NÃO É TOLERÂNCIA. A varredura abaixo continua reprovando qualquer 503 que
 * apareça, inclusive o de arranque: a lista de lacunas do conjunto tem endpoints
 * exatos, com status e corpo medidos, e não existe entrada de curinga (`*`).
 * Aqui a corrida é REMOVIDA antes de medir — e a função que não subir nem sozinha
 * REPROVA este aquecimento (mais estrito do que tolerar o 503 na varredura).
 *
 * Invocado fora do wrapper `zapp-e2e-local` (sem as variáveis do conjunto local),
 * o aquecimento é pulado com aviso; o teste é do conjunto local do cartão.
 */
async function aquecerRuntime(request: APIRequestContext): Promise<void> {
  const url = process.env.VITE_ZAPP_LOCAL_SUPABASE_URL;
  const chave = process.env.VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY;
  const pasta = join(process.cwd(), 'supabase', 'functions');
  if (!url || !chave || !existsSync(pasta)) {
    console.warn('[AQUECIMENTO] sem conjunto local (VITE_ZAPP_LOCAL_SUPABASE_URL/ANON_KEY): pulado');
    return;
  }

  const funcoes = readdirSync(pasta, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory() && !entrada.name.startsWith('_'))
    .map((entrada) => entrada.name)
    .sort();

  const semArranque: string[] = [];
  for (const nome of funcoes) {
    // Uma por vez, de propósito: é a chamada SIMULTÂNEA que corrompe o cache.
    const resposta = await request
      .post(`${url}/functions/v1/${nome}`, {
        headers: { apikey: chave },
        data: {},
        timeout: 25_000,
        failOnStatusCode: false,
      })
      .catch(() => undefined); // rede/tempo esgotado: quem reprova é a varredura
    if (!resposta) continue;
    if (resposta.status() === 503 && (await resposta.text()).includes('BOOT_ERROR')) {
      semArranque.push(nome);
    }
  }

  expect(
    semArranque,
    'o runtime de Edge do conjunto local não arrancou estas funções nem em chamada isolada (BOOT_ERROR)',
  ).toEqual([]);
  console.warn(`[AQUECIMENTO] ${funcoes.length} funções de ponta arrancaram sem BOOT_ERROR`);
}

/* -------------------------------------------------------------------------- */
/* Testes                                                                      */
/* -------------------------------------------------------------------------- */

const PASSOS: { secao?: string; item: ItemNav }[] = [
  ...PRIMARIOS.map((item) => ({ item })),
  ...SECOES.flatMap((secao) =>
    secao.itens.filter((item) => !item.somenteAdmin).map((item) => ({ secao: secao.label, item })),
  ),
];

/** Entradas do mapa que o papel do seed não enxerga: ausência conferida, não ignorada. */
const FORA_DO_PAPEL_DO_SEED = SECOES.flatMap((secao) =>
  secao.itens.filter((item) => item.somenteAdmin).map((item) => item.label),
);

/**
 * Confere que as entradas restritas a administrador NÃO aparecem para o usuário
 * sintético do conjunto local (supervisor). Tirar 'CRM 360°' da varredura sem esta
 * conferência seria esconder a lacuna: aqui a expectativa fica escrita, então o
 * dia em que o papel do seed (ou o porteiro da entrada) mudar, isto REPROVA e a
 * lista de módulos volta a ter de ser revista.
 */
async function conferirEntradasForaDoPapel(page: Page, onde: string): Promise<void> {
  for (const label of FORA_DO_PAPEL_DO_SEED) {
    await expect(
      page.getByRole('button', { name: label, exact: true }),
      `${onde}: "${label}" é admin-only e não pode aparecer para o supervisor do seed local`,
    ).toHaveCount(0);
  }
}

// A varredura inteira (login + 42 percursos do mapa + busca) passa longe do teto padrão de
// 30s do Playwright — este teto é do cartão, não uma espera fixa.
// Sem retry: cada tentativa leva até 22 min e 2 retries (66 min) estouram os 55 min do
// controller isolado — o processo morria antes de imprimir o erro (run 43210181927).
test.describe.configure({ timeout: 15 * 60_000, retries: 0 });

/** Relatório da rodada: lacunas e defeitos SEPARADOS (lacuna é conjunto, defeito é produto). */
function relatarRodada(
  onde: string,
  lacunas: Ocorrencia[],
  defeitos: Ocorrencia[],
  visitados: number,
  total: number,
  trafego: Trafego,
): void {
  const semProva = canceladasSemProva(trafego);
  console.warn(
    `[COBERTURA] ${onde}: ${visitados}/${total} percursos verificados`,
  );
  console.warn(
    `[CANCELADAS] ${onde}: ${trafego.canceladas.length} canceladas, ${semProva.length} sem resposta da mesma URL`,
  );
  console.warn(`[LACUNAS DO CONJUNTO LOCAL] ${onde}: ${lacunas.length}`);
  for (const linha of relatar(onde, lacunas)) console.warn(`  ${linha}`);
  console.warn(`[DEFEITOS DE PRODUTO] ${onde}: ${defeitos.length}`);
  for (const linha of relatar(onde, defeitos)) console.warn(`  ${linha}`);
}

/**
 * AQUECIMENTO DO CONJUNTO LOCAL — UMA VEZ PARA O ARQUIVO INTEIRO.
 *
 * Medido em 08/10 no conjunto local t-a0ace86a (rodadas 1 e 2 deste cartão):
 * chamado DENTRO de cada teste, o aquecimento (74 funções de ponta, uma por vez)
 * rodava duas vezes na mesma rodada — a segunda já com um worker residente por
 * função — e o pico de memória matava o navegador no primeiro módulo do teste
 * seguinte ("Target page, context or browser has been closed"). Aqui ele roda uma
 * vez, antes dos dois testes, e continua com a mesma trava: função que não
 * arrancar CONTINUA REPROVANDO (e a varredura continua reprovando qualquer 503 —
 * esta lista não afrouxa nada).
 *
 * A passada é repetida (até 4) porque o arranque do runtime de Edge do conjunto
 * local falha de forma intermitente ao desempacotar o cache Deno: na rodada 2 a
 * primeira passada deixou `ai-suggest-reply` em BOOT_ERROR e a passada seguinte,
 * do mesmo conjunto, arrancou as 74. Repetir aqui ESTABILIZA o conjunto antes de
 * medir; não é tolerância: se a função não arrancar em nenhuma das passadas,
 * o teste reprova.
 */
test.beforeAll(async ({ request }) => {
  // O default do Playwright para hooks e 30 s, e uma passada de aquecimento (74
  // funcoes de ponta) leva mais que isso: o teto vai no proprio hook. O orçamento
  // agregado deste arquivo fica abaixo dos 55 min do controller isolado:
  // 10 min de aquecimento + 22 min desktop + 22 min celular = 54 min.
  test.setTimeout(10 * 60_000);
  let ultimoErro: unknown;
  for (let passada = 1; passada <= 4; passada += 1) {
    try {
      await aquecerRuntime(request);
      return;
    } catch (erro) {
      ultimoErro = erro;
      console.warn(`[AQUECIMENTO] passada ${passada} não fechou limpa — repetindo a passada inteira`);
    }
  }
  throw ultimoErro;
});

test.describe('Navegação por todos os módulos (desktop)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('abre as 41 entradas mapeadas, o modo Quadro de Tarefas e a busca global sem erro de console nem requisição falha', async ({
    page,
  }) => {
    // A varredura é longa (42 percursos do mapa + busca, cada um com espera de view e de
    // ruído): o teto padrão do Playwright (30 s) não cabe — e o teto fica no
    // próprio spec para ele rodar no config do repositório, sem config própria.
    test.setTimeout(22 * 60_000);
    // O aquecimento do runtime do conjunto local roda UMA vez para o arquivo
    // inteiro (test.beforeAll, mais abaixo): repeti-lo dentro de cada teste
    // dobrava a carga sobre o runtime e o pico de memoria matava o navegador no
    // meio do segundo teste (medido em 08/10, rodadas 1 e 2 do cartao).
    const trafego = observar(page);
    await abrirApp(page);
    let vistos = trafego.ruido.length;
    const lacunasDaRodada: Ocorrencia[] = [];
    const defeitosDaRodada: Ocorrencia[] = [];
    const visitados: string[] = [];

    for (const { secao, item } of PASSOS) {
      const onde = secao ? `desktop/${secao}` : 'desktop';
      const rotulo = item.modo ? item.label + '/' + item.modo : item.label;
      visitados.push(rotulo);
      // Cada seção da barra lateral abre FECHADA: quem abre a dela é a visita do
      // primeiro item DO MAPA daquela seção — que não é necessariamente o primeiro
      // item da seção ('CRM 360°' é admin-only e saiu da varredura). Comparar com
      // `itens[0]` deixava a seção fechada e o clique em 'Carteira' pendurava até o
      // teto do teste (medido em 08/10 no conjunto t-a0ace86a).
      const primeiroDaSecao = SECOES.find((s) => s.label === secao)?.itens.find((i) => !i.somenteAdmin);
      if (secao && item === primeiroDaSecao) {
        await abrirSecaoDesktop(page, secao);
      }
      await clicarDesktop(page, item);
      await abrirModoTarefas(page, item);
      await conferirModulo(page, item, `${onde}/${rotulo}`);
      await conferirSuperficieAdicionada(page, item);

      const { reprovam, lacunas, defeitos } = await julgar(page, trafego, vistos);
      lacunasDaRodada.push(...lacunas);
      defeitosDaRodada.push(...defeitos);
      expect(resumir(reprovam), `${onde} — ${rotulo} produziu ruído não justificado`).toEqual([]);
      vistos = trafego.ruido.length;
    }

    // Busca global (⌘K), pela entrada "Buscar..." da barra lateral.
    await page.getByRole('button', { name: /Busca global/ }).click();
    const campo = page.getByPlaceholder(PLACEHOLDER_BUSCA);
    await expect(campo, 'a busca global não abriu pelo botão "Buscar..."').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(campo, 'a busca global não fechou com Escape').toBeHidden();

    const { reprovam, lacunas, defeitos } = await julgar(page, trafego, vistos);
    lacunasDaRodada.push(...lacunas);
    defeitosDaRodada.push(...defeitos);
    expect(resumir(reprovam), 'desktop — Buscar produziu ruído não justificado').toEqual([]);

    // A varredura já abriu as 6 seções da barra lateral: é agora que a ausência
    // das entradas admin-only diz alguma coisa (com a seção fechada, o item não
    // estaria no DOM de qualquer forma).
    await conferirEntradasForaDoPapel(page, 'desktop');

    // Prova de cobertura: o número de módulos ABERTOS tem de bater com o mapa
    // da barra lateral, senão a varredura passou sem passar por tudo.
    expect(
      visitados.length,
      'a varredura do desktop não visitou todos os percursos do mapa',
    ).toBe(PASSOS.length);

    relatarRodada('desktop', lacunasDaRodada, defeitosDaRodada, visitados.length, PASSOS.length, trafego);
    expect(
      resumir(canceladasSemProva(trafego)),
      'desktop: requisições canceladas que nunca responderam na mesma sessão',
    ).toEqual([]);
  });
});

test.describe('Navegação por todos os módulos (celular 390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('abre as 41 entradas mapeadas pelo menu móvel, o modo Quadro de Tarefas e a busca do cabeçalho sem erro de console nem requisição falha', async ({
    page,
  }) => {
    test.setTimeout(22 * 60_000); // mantém o orçamento agregado abaixo do controller de 55 min
    const trafego = observar(page);
    await abrirApp(page);
    let vistos = trafego.ruido.length;
    const lacunasDaRodada: Ocorrencia[] = [];
    const defeitosDaRodada: Ocorrencia[] = [];
    const visitados: string[] = [];
    // O menu móvel lista os mesmos grupos da barra lateral: na primeira vez que
    // ele abre, a ausência das entradas admin-only é conferida (uma vez basta).
    let foraDoPapelConferido = false;
    const conferirForaDoPapelUmaVez = async () => {
      if (foraDoPapelConferido) return;
      foraDoPapelConferido = true;
      await conferirEntradasForaDoPapel(page, 'celular');
    };

    for (const { secao, item } of PASSOS) {
      const onde = secao ? `celular/${secao}` : 'celular';
      const rotulo = item.modo ? item.label + '/' + item.modo : item.label;
      visitados.push(rotulo);
      await clicarMobile(page, item, conferirForaDoPapelUmaVez);
      await abrirModoTarefas(page, item);
      await conferirModulo(page, item, `${onde}/${rotulo}`);
      await conferirSuperficieAdicionada(page, item);

      const { reprovam, lacunas, defeitos } = await julgar(page, trafego, vistos);
      lacunasDaRodada.push(...lacunas);
      defeitosDaRodada.push(...defeitos);
      expect(resumir(reprovam), `${onde} — ${rotulo} produziu ruído não justificado`).toEqual([]);
      vistos = trafego.ruido.length;
    }

    // Busca global pelo botão "Buscar" do cabeçalho móvel.
    await limparAvisos(page, 'celular/Buscar');
    const buscar = page.getByRole('button', { name: 'Buscar', exact: true });
    try {
      // Teto curto: em vez de pendurar o teste, tenta de novo depois de limpar
      // os avisos outra vez (o cabeçalho do celular vive coberto por eles).
      await buscar.click({ timeout: 20_000 });
    } catch {
      await limparAvisos(page, 'celular/Buscar (2ª tentativa)');
      await buscar.click({ timeout: 20_000 });
    }
    const campo = page.getByPlaceholder(PLACEHOLDER_BUSCA);
    await expect(campo, 'a busca global não abriu pelo botão do cabeçalho').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(campo, 'a busca global não fechou com Escape').toBeHidden();

    const { reprovam, lacunas, defeitos } = await julgar(page, trafego, vistos);
    lacunasDaRodada.push(...lacunas);
    defeitosDaRodada.push(...defeitos);
    expect(resumir(reprovam), 'celular — Buscar produziu ruído não justificado').toEqual([]);

    // Prova de cobertura: idem desktop, pelo menu móvel.
    expect(
      visitados.length,
      'a varredura do celular não visitou todos os percursos do mapa',
    ).toBe(PASSOS.length);

    relatarRodada('celular', lacunasDaRodada, defeitosDaRodada, visitados.length, PASSOS.length, trafego);
    expect(
      resumir(canceladasSemProva(trafego)),
      'celular: requisições canceladas que nunca responderam na mesma sessão',
    ).toEqual([]);
  });
});

/* -------------------------------------------------------------------------- */
/* GUARDA DA VARREDURA — prova, SEM NAVEGADOR, que ruído novo REPROVA          */
/*                                                                             */
/* A varredura só tolera o que casa (a) um endpoint EXATO da lista de lacunas   */
/* do conjunto local, com status e corpo MEDIDOS, (b) um par EXATO de tags      */
/* aninhadas já registrado em test.fixme, ou (c) a sombra de console de uma     */
/* resposta daquele MESMO endpoint com aquele MESMO status. Este bloco chama a  */
/* função PURA que a varredura usa (`classificar`) com ruído sintético e prova  */
/* o lado que uma rodada verde não prova: que todo o resto REPROVA.             */
/* -------------------------------------------------------------------------- */

function respostaSintetica(status: number, url: string): Ocorrencia {
  // usa o MESMO formatador da varredura (textoDaResposta): se o formato do ruído mudar
  // no código de produção, os testes de guarda caem junto em vez de conferir uma cópia.
  return { tipo: 'resposta', texto: textoDaResposta(status, 'GET', url) };
}

function consoleSintetico(texto: string, url?: string): Ocorrencia {
  return { tipo: 'console', texto, url };
}

function medidaSintetica(url: string, status: number, corpo: string): MedidaResposta {
  return { url, status, corpo };
}

const HOST_LOCAL = 'http://127.0.0.1:21186';
const SIP_URL = `${HOST_LOCAL}/functions/v1/get-sip-password`;
const CORPO_SIP = '{"error":"SIP não configurado","code":"SIP_NOT_CONFIGURED"}';
const NADA_JUSTIFICADO = new Set<string>();

test.describe('Guarda da varredura: ruído novo REPROVA', () => {
  test('mapa preserva 41 entradas e os modos Lista/Quadro em 42 percursos distintos', () => {
    expect(PASSOS).toHaveLength(42);
    expect(new Set(PASSOS.map(({ item }) => item.id)).size).toBe(41);
    // Onda 0-T: Telefonia (`voip`) saiu da navegação primária.
    expect(PASSOS.filter(({ item }) => item.id === 'voip')).toEqual([]);
    expect(new Set(PASSOS.map(({ item }) => item.id + '/' + (item.modo ?? ''))).size).toBe(PASSOS.length);
    const tarefas = PASSOS.filter(({ item }) => item.id === 'tasks').map(({ item }) => item);
    expect(tarefas.map(item => item.modo).sort()).toEqual(['Lista', 'Quadro']);
    expect(tarefas.every(item => item.label === 'Tarefas')).toBe(true);
    expect(PASSOS.filter(({ item }) => item.modo && item.id !== 'tasks')).toEqual([]);
  });
  test('endpoint novo (fora da lista) REPROVA mesmo com status conhecido', () => {
    const url = `${HOST_LOCAL}/functions/v1/endpoint-novo`;
    const ocorrencia = respostaSintetica(503, url);
    const { reprovam, lacunas } = classificar(
      [ocorrencia],
      [medidaSintetica(url, 503, '"error":"qualquer coisa"')],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam), 'endpoint novo passou pela varredura').toHaveLength(1);
    expect(lacunas).toHaveLength(0);
  });

  test('endpoint da lista com OUTRO status REPROVA', () => {
    const ocorrencia = respostaSintetica(500, SIP_URL);
    const { reprovam } = classificar(
      [ocorrencia],
      [medidaSintetica(SIP_URL, 500, CORPO_SIP)],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam), 'status fora do declarado passou pela varredura').toHaveLength(1);
  });

  test('endpoint e status da lista, corpo FORA da assinatura REPROVA', () => {
    const ocorrencia = respostaSintetica(503, SIP_URL);
    const { reprovam } = classificar(
      [ocorrencia],
      [medidaSintetica(SIP_URL, 503, '{"error":"outra coisa"}')],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam), 'corpo fora da assinatura passou pela varredura').toHaveLength(1);
  });

  test('duas respostas iguais usam medidas em ordem: a segunda com corpo fora da assinatura REPROVA', () => {
    const primeira = respostaSintetica(503, SIP_URL);
    const segunda = respostaSintetica(503, SIP_URL);
    const { reprovam, lacunas } = classificar(
      [primeira, segunda],
      [medidaSintetica(SIP_URL, 503, CORPO_SIP), medidaSintetica(SIP_URL, 503, '{"error":"BOOT_ERROR"}')],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam), 'a segunda resposta reaproveitou a medida da primeira').toHaveLength(1);
    expect(reprovam[0], 'a ocorrência reprovada precisa ser a segunda resposta').toBe(segunda);
    expect(lacunas).toHaveLength(1);
  });

  test('endpoint, status e corpo MEDIDOS da lista viram lacuna do conjunto local', () => {
    const ocorrencia = respostaSintetica(503, SIP_URL);
    const { reprovam, lacunas } = classificar(
      [ocorrencia],
      [medidaSintetica(SIP_URL, 503, CORPO_SIP)],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam)).toEqual([]);
    expect(lacunas).toHaveLength(1);
    expect(lacunas[0].tolerada?.motivo, 'a tolerância não aponta a lacuna medida').toContain('SIP_PASSWORD');
  });

  test('resposta >= 400 sem medida nenhuma (REST, 4xx de validação) REPROVA', () => {
    const ocorrencia = respostaSintetica(400, `${HOST_LOCAL}/rest/v1/contatos?select=id`);
    const { reprovam } = classificar([ocorrencia], [], NADA_JUSTIFICADO);
    expect(resumir(reprovam), '4xx sem prova medida passou pela varredura').toHaveLength(1);
  });

  test('cancelamento local do Speed Insights é exato; outro cancelamento REPROVA', () => {
    const trafego: Trafego = {
      ruido: [],
      responderam: new Set(),
      canceladas: [
        {
          metodo: 'GET',
          url: 'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js',
          motivo: 'net::ERR_BLOCKED_BY_ORB',
        },
        {
          metodo: 'GET',
          url: 'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js',
          motivo: 'net::ERR_FAILED',
        },
        {
          metodo: 'GET',
          url: 'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js',
          motivo: 'net::ERR_INTERNET_DISCONNECTED',
        },
        { metodo: 'GET', url: URL_FONTES_INDEX_HTML, motivo: 'net::ERR_INTERNET_DISCONNECTED' },
        { metodo: 'GET', url: URL_FONTES_INDEX_HTML, motivo: 'net::ERR_FAILED' },
        {
          metodo: 'GET',
          url: 'https://fonts.googleapis.com/css2?family=Roboto&display=swap',
          motivo: 'net::ERR_INTERNET_DISCONNECTED',
        },
        { metodo: 'GET', url: 'https://cdn.exemplo.com/lib.js', motivo: 'net::ERR_INTERNET_DISCONNECTED' },
        { metodo: 'GET', url: `${HOST_LOCAL}/functions/v1/get-sip-password`, motivo: 'net::ERR_ABORTED' },
      ],
    };

    expect(
      canceladasSemProva(trafego).map((c) => `${c.url} ${c.motivo}`),
      'cancelamento não medido passou pela varredura',
    ).toEqual([
      'https://va.vercel-scripts.com/v1/speed-insights/script.debug.js net::ERR_FAILED',
      `${URL_FONTES_INDEX_HTML} net::ERR_FAILED`,
      'https://fonts.googleapis.com/css2?family=Roboto&display=swap net::ERR_INTERNET_DISCONNECTED',
      'https://cdn.exemplo.com/lib.js net::ERR_INTERNET_DISCONNECTED',
      `${HOST_LOCAL}/functions/v1/get-sip-password net::ERR_ABORTED`,
    ]);
    expect(
      readFileSync(join(process.cwd(), 'index.html'), 'utf8'),
      'a tolerância das fontes vale só para a URL que o index.html carrega',
    ).toContain(`href="${URL_FONTES_INDEX_HTML}" rel="stylesheet"`);
  });

  test('console.error sem resposta justificada REPROVA (status solto não tolera)', () => {
    const justificadas = new Set([`${caminhoDaFuncao(SIP_URL)}#503`]);
    const outraUrl = consoleSintetico(
      'Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
      `${HOST_LOCAL}/functions/v1/outra-funcao`,
    );
    const semUrl = consoleSintetico('Uncaught TypeError: nao e funcao');
    const { reprovam } = classificar([outraUrl, semUrl], [], justificadas);
    expect(resumir(reprovam), 'console.error tolerado por status solto').toHaveLength(2);
  });

  test('sombra de console com URL da mensagem só casa com a resposta MEDIDA correspondente', () => {
    const resposta = respostaSintetica(503, SIP_URL);
    const sombra = consoleSintetico(
      'Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
      SIP_URL,
    );
    const { reprovam, lacunas } = classificar(
      [resposta, sombra],
      [medidaSintetica(SIP_URL, 503, CORPO_SIP)],
      NADA_JUSTIFICADO,
    );
    expect(resumir(reprovam)).toEqual([]);
    expect(lacunas).toHaveLength(2);
    expect(lacunas[1].tolerada?.motivo, 'a sombra não aponta a ocorrência exata que a justificou').toContain('#0');

    const sozinha = classificar([sombra], [], NADA_JUSTIFICADO);
    expect(resumir(sozinha.reprovam), 'sombra sem resposta medida na sessão passou pela varredura').toHaveLength(1);
  });

  test('sombra sem URL na mensagem só casa com a resposta MEDIDA que a precede', () => {
    const resposta = respostaSintetica(503, SIP_URL);
    const sombra = consoleSintetico(
      'Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
    );

    const comResposta = classificar(
      [resposta, sombra],
      [medidaSintetica(SIP_URL, 503, CORPO_SIP)],
      NADA_JUSTIFICADO,
    );
    expect(resumir(comResposta.reprovam)).toEqual([]);
    expect(comResposta.lacunas).toHaveLength(2);

    const sozinha = classificar([sombra], [], NADA_JUSTIFICADO);
    expect(
      resumir(sozinha.reprovam),
      'sombra sem resposta medida na sessão passou pela varredura',
    ).toHaveLength(1);
  });

  test('SIP 401 e Device 500 com corpo exato são lacunas de ambiente; corpo fora da assinatura REPROVA', () => {
      const lacunasDeAmbiente: Array<[string, number, string]> = [
      [SIP_URL, 401, '{"error":"Invalid or expired token"}'],
        [HOST_LOCAL + '/functions/v1/detect-new-device', 500, '{"error":"Internal server error"}'],
      ];
      for (const [url, status, body] of lacunasDeAmbiente) {
        const { reprovam, lacunas } = classificar(
          [respostaSintetica(status, url)], [medidaSintetica(url, status, body)], NADA_JUSTIFICADO,
        );
        expect(resumir(reprovam), 'lacuna de ambiente voltou a reprovar').toEqual([]);
        expect(lacunas).toHaveLength(1);
        expect(lacunas[0].tolerada?.origem, 'lacuna não apontou a origem correta').toBe('lacuna');
    }

      // Corpo fora da assinatura declarada (ex.: 401 com shape de DEFEITO) continua reprovando.
      const foraDaAssinatura = classificar(
        [respostaSintetica(401, SIP_URL)],
        [medidaSintetica(SIP_URL, 401, '{"code":"UNAUTHORIZED_NO_AUTH_HEADER"}')],
        NADA_JUSTIFICADO,
      );
      expect(resumir(foraDaAssinatura.reprovam), 'corpo fora da assinatura passou pela varredura').toHaveLength(1);
      expect(foraDaAssinatura.defeitos).toHaveLength(0);
      expect(DEFEITOS_DE_PRODUTO).toEqual([]);
    });

  test('pares de tags corrigidos e pares novos REPROVAM, sem tolerância DOM', () => {
    const novo = consoleSintetico(
      'In HTML, %s cannot be a descendant of <%s>.\nThis will cause a hydration error.%s <span> table',
    );
    const botao = consoleSintetico(
      'In HTML, %s cannot be a descendant of <%s>.\nThis will cause a hydration error.%s <button> button',
    );
    const item = consoleSintetico('<li> cannot contain a nested <li>.');
    const paragrafo = consoleSintetico('In HTML, <div> cannot be a descendant of <p>.');
    const { reprovam, defeitos } = classificar([novo, botao, item, paragrafo], [], NADA_JUSTIFICADO);
    expect(resumir(reprovam), 'par de tags novo passou pela varredura').toHaveLength(4);
    expect(defeitos).toHaveLength(0);
    expect(NINHOS_DE_PRODUTO, 'regressão DOM voltou a ser tolerada').toEqual([]);
  });
});

/* -------------------------------------------------------------------------- */
/* REGRESSÕES DO PRODUTO — DOM e HTTP exigem execução e conclusão reais      */
/*                                                                             */
/* SIP aceita as lacunas exatas 503 e 401; Device aceita a lacuna exata 500.   */
/* Corpo fora da assinatura declarada continua reprovando na varredura.        */
/* -------------------------------------------------------------------------- */

/** Ocorrências de console, na janela, cujo par de tags aninhadas é o pedido. */
function aninhadosNaJanela(trafego: Trafego, desde: number, ancestral: string, descendente: string): Ocorrencia[] {
  return trafego.ruido.slice(desde).filter((ocorrencia) => {
    if (ocorrencia.tipo !== 'console') return false;
    const par = parAninhamento(ocorrencia.texto);
    return par?.ancestral === ancestral && par?.descendente === descendente;
  });
}

/**
 * REGRESSÃO (área de telas): o favorito já é irmão do botão em SidebarNavItem.
 * O defeito histórico punha o favorito dentro do botão do item. O React avisa por
 * `console.error` ("In HTML, <button> cannot be a descendant of <button>").
 * MEDIDO em 07/10 no conjunto local, ao expandir qualquer seção da barra.
 */
test('DEFEITO: a barra lateral aninha o <button> de favoritos dentro do <button> do item', async ({ page }) => {
  const trafego = observar(page);
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.addInitScript(() => { window.localStorage.setItem('zen-mode', 'false'); });
  await abrirApp(page);
  await abrirSecaoDesktop(page, 'Vendas & CRM');
  await expect(page.getByRole('button', { name: 'Vendas & CRM — recolher', exact: true })).toBeVisible();
  const grupo = page.getByRole('navigation', { name: 'Vendas & CRM', exact: true });
  await expect(grupo).toBeVisible();
  const carteira = grupo.getByRole('button', { name: 'Carteira', exact: true });
  await expect(carteira).toBeVisible();
  const linha = grupo.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Carteira', exact: true }) });
  await expect(linha).toHaveCount(1);
  const favorito = linha.getByRole('button', { name: /^(Adicionar aos|Remover dos) favoritos$/ });
  await expect(favorito).toHaveCount(1);
  await carteira.hover();
  await expect(favorito).toBeVisible();
  await expect(grupo.locator('button button'), 'botões da barra lateral devem ser irmãos').toHaveCount(0);
  const erros = aninhadosNaJanela(trafego, 0, 'button', 'button');
  expect(resumir(erros), 'a barra lateral ainda aninha o botão de favoritos dentro do botão do item').toEqual([]);
});

/**
 * REGRESSÃO (área de telas): BreadcrumbSeparator e BreadcrumbItem renderizam li
 * e devem ser irmãos no ol. O aninhamento anterior era recusado pelo React
 * ("<li> cannot contain a nested <li>"). MEDIDO em 07/10 nas telas com
 * trilha de navegação (Tarefas) e na view do Quadro (pipeline).
 */
test('DEFEITO: <li> dentro de <li> na trilha de navegação (PageHeader) e no Quadro', async ({ page }) => {
  const trafego = observar(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirApp(page);
  for (const view of ['tasks', 'pipeline']) {
    await page.goto(`/?view=${view}`);
    const principal = page.getByRole('main');
    await expect(principal.getByRole('heading', { name: 'Tarefas', exact: true })).toBeVisible();
    if (view === 'pipeline') {
      await expect(page).toHaveURL((url) => url.searchParams.get('view') === 'tasks');
      await expect(principal.getByTestId('tasks-mode').getByRole('button', { name: 'Quadro', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(principal.getByTestId('board-track')).toBeVisible();
    }
    const trilha = principal.getByRole('navigation', { name: 'breadcrumb', exact: true });
    await expect(trilha).toBeVisible();
    await expect(trilha.getByRole('link', { name: 'Início', exact: true })).toBeVisible();
    const atual = trilha.getByRole('link', { name: 'Tarefas', exact: true });
    await expect(atual).toBeVisible();
    await expect(atual).toHaveAttribute('aria-current', 'page');
    await expect(trilha.locator('ol > li[role="presentation"][aria-hidden="true"]')).toHaveCount(1);
    await expect(trilha.locator('li li'), 'separadores e itens devem ser irmãos').toHaveCount(0);
  }
  const erros = aninhadosNaJanela(trafego, 0, 'li', 'li');
  expect(resumir(erros), 'a trilha do PageHeader e o Quadro ainda aninham <li> dentro de <li>').toEqual([]);
});

/**
 * REGRESSÃO (área de telas): o Badge real do catálogo é um div; seu wrapper no
 * subtítulo não pode ser p. O React avisa "In HTML, <div> cannot be a descendant
 * of <p>" para o defeito anterior. MEDIDO em 07/10 ao abrir
 * Sistema > Documentação.
 */
test('DEFEITO: a Documentação põe o selo do catálogo (<div>) dentro de um <p>', async ({ page }) => {
  const trafego = observar(page);
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.addInitScript(() => { window.localStorage.setItem('zen-mode', 'false'); });
  await abrirApp(page);
  await abrirSecaoDesktop(page, 'Sistema');
  await clicarDesktop(page, { id: 'docs', label: 'Documentação' });
  const principal = page.getByRole('main');
  await expect(principal.getByRole('heading', { name: 'Funcionalidades do Sistema', exact: true })).toBeVisible();
  const selo = principal.getByTestId('catalog-status-badge');
  await expect(selo).toHaveCount(1);
  await expect(selo).toBeVisible();
  await expect(selo).toHaveText(/^\d+ (ativas|desativadas?)$/);
  await expect(principal.locator('p div'), 'o selo não pode ficar dentro de um parágrafo').toHaveCount(0);
  const erros = aninhadosNaJanela(trafego, 0, 'p', 'div');
  expect(resumir(erros), 'a Documentação ainda põe o selo do catálogo (<div>) dentro de um <p>').toEqual([]);
});

interface IsolatedHttpEnvironment { baseURL: string; anonKey: string }

/** A admissão precede entrar(), a leitura do JWT e qualquer novo login. */
async function isolatedHttpEnvironment(): Promise<IsolatedHttpEnvironment> {
  const environment = {
    baseURL: process.env.E2E_SUPABASE_URL_OVERRIDE?.trim() ?? '',
    anonKey: process.env.E2E_SUPABASE_PUBLISHABLE_KEY_OVERRIDE?.trim() ?? '',
  };
  await assertIsolatedFixtureEnvironment(environment);
  return environment;
}

async function isolatedJson(
  request: APIRequestContext, environment: IsolatedHttpEnvironment, path: string,
  options: { method?: 'GET' | 'POST'; token?: string; data?: Record<string, unknown> } = {},
): Promise<unknown> {
  await assertIsolatedFixtureEnvironment(environment);
  return startedIsolatedJson(request, environment, path, options);
}

/** Chamada interna: só usada logo após a admissão simples ou da dupla. */
async function startedIsolatedJson(
  request: APIRequestContext, environment: IsolatedHttpEnvironment, path: string,
  options: { method?: 'GET' | 'POST'; token?: string; data?: Record<string, unknown> } = {},
): Promise<unknown> {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('[e2e-http/local-path]');
  let response;
  try {
    response = await request.fetch(environment.baseURL + path, {
      method: options.method ?? 'GET',
      headers: {
        apikey: environment.anonKey,
        ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
      },
      ...(options.data ? { data: options.data } : {}),
      maxRedirects: 0,
      failOnStatusCode: false,
    });
  } catch { throw new Error('[e2e-http/local-request]'); }
  try {
    if (response.status() !== 200) throw new Error('[e2e-http/local-status]');
    try { return await response.json(); }
    catch { throw new Error('[e2e-http/local-json]'); }
  } finally {
    await response.dispose().catch(() => undefined);
  }
}

const sessionPath = (identity: SessionIdentity) =>
  '/rest/v1/user_sessions?user_id=eq.' + identity.userId + '&auth_session_id=eq.' + identity.authSessionId +
  '&select=id,user_id,auth_session_id,device_id,is_active';

async function completedDeviceBoot(page: Page, environment: IsolatedHttpEnvironment) {
  await assertIsolatedFixtureEnvironment(environment);
  const observation = observeIsolatedFunctionPosts(page, 'detect-new-device');
  try {
    await abrirApp(page);
    await expect(page.getByRole('main'), 'o app precisa montar para observar o boot real').toBeVisible();
    const calls = await observation.completed();
    const results = calls.map((call) => requireDeviceResult(call.status, call.body));
    const first = results[0];
    if (results.some((result) => result.device_id !== first.device_id || result.session_id !== first.session_id)) {
      throw new Error('[e2e-http/boot-identity]');
    }
    return { call: calls[0], result: first };
  } finally {
    observation.dispose();
  }
}

/**
 * O boot é uma prova própria. A integração abaixo provoca DUAS chamadas para
 * uma sessão Auth nova, usando dispositivo já conhecido para não disputar a
 * cota de alertas por minuto. Isso prova identidade e concorrência da sessão;
 * o interleaving do INSERT de dispositivo continua nos testes reais do handler.
 */
async function verifyConcurrentDeviceSession(page: Page, request: APIRequestContext): Promise<void> {
  const environment = await isolatedHttpEnvironment();
  const boot = await completedDeviceBoot(page, environment);
  await assertIsolatedFixtureEnvironment(environment);
  const bootToken = readBearerAccessToken(await boot.call.request.headerValue('authorization'));
  const previous = readIsolatedSessionIdentity(bootToken);
  const email = process.env.E2E_TEST_EMAIL ?? '';
  const user = await isolatedJson(request, environment, '/auth/v1/user', { token: bootToken });
  requireSyntheticUser(user, previous, email);
  const knownRows = await isolatedJson(request, environment,
    '/rest/v1/user_devices?id=eq.' + boot.result.device_id + '&user_id=eq.' + previous.userId +
    '&select=id,user_id,device_fingerprint', { token: bootToken });
  const fingerprint = requireOwnedDevice(knownRows, previous, boot.result);
  requireCanonicalSession(await isolatedJson(request, environment, sessionPath(previous), { token: bootToken }),
    previous, boot.result);

  await assertIsolatedFixtureEnvironment(environment);
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email.endsWith('@example.invalid') || !password) throw new Error('[e2e-http/synthetic-login]');
  const login = await isolatedJson(request, environment, '/functions/v1/auth-login', {
    method: 'POST', data: { email, password, mode: 'login', userAgent: 'isolated-session-concurrency' },
  });
  const token = readLoginAccessToken(login);
  const fresh = readIsolatedSessionIdentity(token);
  requireFreshAuthSession(fresh, previous);
  requireSyntheticUser(await isolatedJson(request, environment, '/auth/v1/user', { token }), fresh, email);
  requireSessionAbsent(await isolatedJson(request, environment, sessionPath(fresh), { token }));
  const data = { device_fingerprint: fingerprint, browser: 'Isolated E2E', os: 'Isolated E2E',
    device_name: 'Synthetic concurrent session' };
  // As duas chamadas começam antes de await. APIResponse.json() só resolve
  // depois do corpo; não basta observar headers ou ausência imediata de erro.
  await assertIsolatedFixtureEnvironment(environment);
  const requests = [
    startedIsolatedJson(request, environment, '/functions/v1/detect-new-device', { method: 'POST', token, data }),
    startedIsolatedJson(request, environment, '/functions/v1/detect-new-device', { method: 'POST', token, data }),
  ];
  const outcomes = await Promise.allSettled(requests);
  if (outcomes.some((outcome) => outcome.status !== 'fulfilled')) throw new Error('[e2e-http/concurrent-request]');
  const results = outcomes.map((outcome) => {
    if (outcome.status !== 'fulfilled') throw new Error('[e2e-http/concurrent-request]');
    return requireDeviceResult(200, outcome.value);
  });
  const canonical = requireSameKnownSession(results, boot.result.device_id);
  requireCanonicalSession(await isolatedJson(request, environment, sessionPath(fresh), { token }), fresh, canonical);
}

/**
 * Onda 0-T: o login e a abertura da tela de Telefonia NÃO pedem mais a linha SIP
 * (`useSipClient`, provisionamento automático desligado); só o clique explícito
 * em "Reconectar linha" pede. A prova no ambiente isolado é dupla: nenhum POST a
 * get-sip-password no boot nem ao montar a tela, e o clique dispara o
 * provisionamento autenticado de verdade (o 503 SIP_NOT_CONFIGURED é a assinatura
 * do ambiente local, que não tem SIP_PASSWORD). Nenhuma chamada manual da função,
 * mudança de lock ou segredo SIP no teste.
 */
test('Onda 0-T: abrir o app e a Telefonia não pede a linha SIP; o clique "Reconectar linha" pede', async ({ page }) => {
  await isolatedHttpEnvironment();
  const pedidos: string[] = [];
  const ouvirPedidoSip = (request: Request) => {
    if (request.method() === 'POST' && request.url().endsWith('/functions/v1/get-sip-password')) {
      pedidos.push(request.url());
    }
  };
  page.on('request', ouvirPedidoSip);
  try {
    await abrirApp(page);
    await expect(page.getByRole('main'), 'o app precisa montar antes de abrir Telefonia').toBeVisible();
    await page.goto('/?view=voip');
    await expect(page.getByTestId('tel-view'), 'a tela de Telefonia precisa montar').toBeVisible();
    const reconectar = page.getByTestId('tel-reconnect-line');
    await expect(reconectar, 'com a linha parada o pedido explícito precisa estar disponível').toBeVisible();
    await limparAvisos(page, 'telefonia');
    // Janela de prova da ausência: se o boot ou a tela pedissem a linha, o POST já
    // teria saído quando o efeito de montagem rodou.
    await page.waitForTimeout(1_500);
    expect(pedidos, 'o login ou a abertura da Telefonia pediu a senha SIP (Onda 0-T desligou)').toEqual([]);
    // A observação só registra a partir daqui: o clique é o único gatilho.
    const observation = observeIsolatedFunctionPosts(page, 'get-sip-password');
    try {
      await reconectar.click();
      const calls = await observation.completed();
      calls.forEach(requireSipNotConfigured);
      expect(pedidos.length, 'todo POST observado precisa ser o do clique explícito').toBe(calls.length);
    } finally {
      observation.dispose();
    }
  } finally {
    page.off('request', ouvirPedidoSip);
  }
});

test('detect-new-device conclui o aviso real de boot com uma sessão identificada', async ({ page }) => {
  const environment = await isolatedHttpEnvironment();
  await completedDeviceBoot(page, environment);
});

test('detect-new-device preserva uma linha canônica em duas chamadas concorrentes de uma sessão Auth nova', async ({ page, request }) => {
  await verifyConcurrentDeviceSession(page, request);
});
