/**
 * Sinal "pode fechar" do cliente no WhatsApp -> formalizacao da venda.
 *
 * Regra de negocio (CONTRATO do coordenador, mural 14/12/2026 20:22): venda
 * fechada e SEMPRE por e-mail, e quem formaliza e o Champions — dono do pedido
 * e do e-mail de formalizacao. O Zapp e o canal onde o cliente responde "pode
 * fechar"; ele NAO formaliza, NAO cria pedido e NAO envia e-mail ao cliente
 * (trava K7 do manual). O papel desta rotina e so: detectar o sinal na entrada
 * e avisar o dono da formalizacao, para o closer ser acionado e o e-mail ser
 * reenviado.
 *
 * Falha aqui NUNCA pode derrubar a entrada da mensagem: a ingestao ja aconteceu
 * e o texto do cliente ja esta na conversa. Sem `CHAMPIONS_PODE_FECHAR_URL` (ou
 * sem o segredo) configurado, a rotina nao chama ninguem (fail-open) e devolve o
 * motivo ao chamador — o atendimento segue normalmente.
 *
 * Por que a deteccao e conservadora: a acao disparada e um aviso humano, nao um
 * efeito automatico no pedido; ainda assim, negacao explicita ("nao pode
 * fechar", "ainda nao") e descartada para nao acionar o closer por engano.
 */

export const EVENTO_PODE_FECHAR = "venda.pode_fechar.v1";
export const HEADER_SEGREDO = "x-zapp-secret";
export const TIMEOUT_MS = 8_000;
export const JANELA_DEDUPE_MS = 30 * 60 * 1_000;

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
