/**
 * Sinal "pode fechar" do cliente no WhatsApp -> evento para o dono da formalizacao.
 *
 * Regra de negocio (CONTRATO do coordenador, mural 14/12/2026 20:22, revisado em
 * 15/12/2026 01:17): venda fechada e SEMPRE por e-mail, e quem formaliza e o
 * Champions ? dono do pedido e do e-mail de formalizacao. O Zapp e o canal onde o
 * cliente responde "pode fechar"; ele NAO formaliza, NAO cria pedido e NAO envia
 * e-mail ao cliente (trava K7 do manual). O papel desta rotina e so: detectar o
 * sinal na entrada e emitir o FATO na outbox de eventos, para o dono da carteira
 * criar a TAREFA do vendedor responsavel e reenviar o e-mail de formalizacao.
 *
 * Por que outbox e nao POST direto (CORRIGIR de 15/12 01:17): aviso entre sistemas
 * e EVENTO DO KIT ? grava na outbox generica (`public.outbox_events`), com
 * envelope, assinatura HMAC e idempotencia por `(origem, event_id)`. O despachante
 * entrega, tenta de novo e morre na dead-letter; uma chamada HTTP com segredo
 * proprio (`x-zapp-secret`) e contrato fora do registro nao tinha entrega garantida
 * nem retentativa ? se o Champions estivesse fora do ar, o sinal se perdia.
 *
 * Falha aqui NUNCA pode derrubar a entrada da mensagem: a ingestao ja aconteceu e o
 * texto do cliente ja esta na conversa. Mas falha tambem NAO pode ser silencio
 * (CORRIGIR de 15/12, item 2): todo erro que impede o evento de existir grava uma
 * linha em `public.webhook_failures` ? dead-letter que a operacao ve na tela e
 * reprocessa. Sem `EVENTOS_HMAC_SECRET` nada e gravado (fail-closed: assinatura de
 * mentira e pior que nao gravar) e a dead-letter registra o motivo.
 *
 * Por que a deteccao e conservadora: a acao disparada e um aviso humano, nao um
 * efeito automatico no pedido; negacao explicita ("nao pode fechar", "ainda nao") e
 * contexto que nao e venda ("pode fechar a conta") sao descartados para nao acionar
 * o vendedor por engano.
 */

/**
 * Tipo do evento. PROPOSTO ao coordenador para registro no kit (mural
 * 16/12/2026): `cliente.sinalizou_fechamento` ? fato do cliente, verbo no
 * passado, sem prometer efeito (o Zapp nao formaliza). Ate o registro, o tipo
 * viaja no envelope e o `versao` acompanha a evolucao do `dados`.
 */
export const TIPO_EVENTO = "cliente.sinalizou_fechamento";
export const VERSAO_EVENTO = 1;
/** Produtor do evento: forma com `event_id` a chave de idempotencia da outbox. */
export const ORIGEM_EVENTO = "whatsapp-webhook";
/** Segredo HMAC do canal de eventos (compartilhado com os despachantes). */
export const SEGREDO_ENV = "EVENTOS_HMAC_SECRET";
export const TIMEOUT_MS = 8_000;
export const JANELA_DEDUPE_MS = 30 * 60 * 1_000;
/** `endpoint` da dead-letter: agrupa o que a operacao precisa ver desta rotina. */
export const ENDPOINT_DEAD_LETTER = "pode-fechar";

export interface SinalPodeFechar {
  telefone: string;
  nome: string | null;
  texto: string;
  externalId: string;
  connectionId: string;
  recebidoEm: string;
}

export type StatusAviso = "enviado" | "desligado" | "duplicado" | "falhou";

export interface ResultadoAviso {
  status: StatusAviso;
  http?: number;
  motivo?: string;
}

/** Gatilhos aceitos, avaliados sobre o texto normalizado. */
const GATILHOS: ReadonlyArray<{ nome: string; padrao: RegExp }> = [
  { nome: "pode_fechar", padrao: /\bpode(mos)? fechar\b/ },
  { nome: "fecha_pedido", padrao: /\bfecha (o|esse|este) pedido\b/ },
  { nome: "pode_emitir_pedido", padrao: /\bpode (emitir|gerar|mandar|enviar) (o )?pedido\b/ },
  { nome: "ja_pode_fechar", padrao: /\bja (pode|podemos) (fechar|emitir)\b/ },
];

/** Negacoes: presentes, o sinal NAO e emitido. */
const NEGACOES: ReadonlyArray<RegExp> = [
  /\bnao (pode|podemos|quero|vou|da) (fechar|emitir)\b/,
  /\bnao (e|eh) para fechar\b/,
  /\bnao fecha\b/,
  /\bainda nao\b/,
];

/** Minusculas, sem acento, sem pontuacao e com espaco simples. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Devolve o nome do gatilho encontrado, ou `null`.
 * `null` cobre texto vazio, mensagem sem texto (midia) e negacao explicita.
 */
export function detectarPodeFechar(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return null;
  for (const negacao of NEGACOES) {
    if (negacao.test(normalizado)) return null;
  }
  for (const gatilho of GATILHOS) {
    if (gatilho.padrao.test(normalizado)) return gatilho.nome;
  }
  return null;
}

export function montarCorpo(sinal: SinalPodeFechar): Record<string, unknown> {
  return {
    evento: EVENTO_PODE_FECHAR,
    telefone: sinal.telefone,
    nome: sinal.nome,
    texto: sinal.texto,
    externalId: sinal.externalId,
    connectionId: sinal.connectionId,
    recebidoEm: sinal.recebidoEm,
  };
}

export interface DepsAviso {
  fetchImpl?: typeof fetch;
  agora?: () => number;
  url?: string | null;
  segredo?: string | null;
}

/** Ultimo aviso aceito por telefone — evita 3 avisos se o cliente repetir a frase. */
let ultimosAvisos = new Map<string, number>();

export function limparDedupe(): void {
  ultimosAvisos = new Map();
}

function lerEnv(nome: string): string | null {
  try {
    const valor = Deno.env.get(nome);
    return valor && valor.trim() !== "" ? valor.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Avisa o dono da formalizacao. Nunca lanca: o resultado diz o que aconteceu.
 * So marca o dedupe quando o receptor confirma (2xx) — falha continua tentavel
 * na proxima mensagem do mesmo cliente.
 */
export async function avisarFormalizacao(
  sinal: SinalPodeFechar,
  deps: DepsAviso = {},
): Promise<ResultadoAviso> {
  const url = deps.url !== undefined ? deps.url : lerEnv("CHAMPIONS_PODE_FECHAR_URL");
  const segredo = deps.segredo !== undefined ? deps.segredo : lerEnv("CHAMPIONS_PODE_FECHAR_SECRET");
  if (!url) return { status: "desligado", motivo: "CHAMPIONS_PODE_FECHAR_URL ausente" };
  if (!segredo) return { status: "desligado", motivo: "CHAMPIONS_PODE_FECHAR_SECRET ausente" };

  const agora = (deps.agora ?? Date.now)();
  const anterior = ultimosAvisos.get(sinal.telefone);
  if (anterior !== undefined && agora - anterior < JANELA_DEDUPE_MS) {
    return { status: "duplicado", motivo: "mesmo telefone avisado ha menos de 30 min" };
  }

  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  try {
    const resposta = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", [HEADER_SEGREDO]: segredo },
      body: JSON.stringify(montarCorpo(sinal)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (resposta.ok) {
      ultimosAvisos.set(sinal.telefone, agora);
      return { status: "enviado", http: resposta.status };
    }
    return { status: "falhou", http: resposta.status, motivo: `HTTP ${resposta.status}` };
  } catch (erro) {
    return { status: "falhou", motivo: erro instanceof Error ? erro.message : String(erro) };
  }
}
