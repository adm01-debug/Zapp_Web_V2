/**
 * Sinal "pode fechar" do cliente no WhatsApp -> evento para o dono da formalizacao.
 *
 * Regra de negocio (CONTRATO do coordenador, mural 14/12/2026 20:22, revisado em
 * 15/12/2026 01:17): venda fechada e SEMPRE por e-mail, e quem formaliza e o
 * Champions — dono do pedido e do e-mail de formalizacao. O Zapp e o canal onde o
 * cliente responde "pode fechar"; ele NAO formaliza, NAO cria pedido e NAO envia
 * e-mail ao cliente (trava K7 do manual). O papel desta rotina e so: detectar o
 * sinal na entrada e emitir o FATO na outbox de eventos, para o dono da carteira
 * criar a TAREFA do vendedor responsavel e reenviar o e-mail de formalizacao.
 *
 * Por que outbox e nao POST direto (CORRIGIR de 15/12 01:17): aviso entre sistemas
 * e EVENTO DO KIT — grava na outbox generica (`public.outbox_events`), com
 * envelope, assinatura HMAC e idempotencia por `(origem, event_id)`. O despachante
 * entrega, tenta de novo e morre na dead-letter; uma chamada HTTP com segredo
 * proprio (`x-zapp-secret`) e contrato fora do registro nao tinha entrega garantida
 * nem retentativa — se o Champions estivesse fora do ar, o sinal se perdia.
 *
 * Falha aqui NUNCA pode derrubar a entrada da mensagem: a ingestao ja aconteceu e o
 * texto do cliente ja esta na conversa. Mas falha tambem NAO pode ser silencio
 * (CORRIGIR de 15/12, item 2): todo erro que impede o evento de existir grava uma
 * linha em `public.webhook_failures` — dead-letter que a operacao ve na tela e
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
 * 16/12/2026): `cliente.sinalizou_fechamento` — fato do cliente, verbo no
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

/** Gatilhos aceitos, avaliados sobre o texto normalizado. */
const GATILHOS: ReadonlyArray<{ nome: string; padrao: RegExp }> = [
  { nome: "pode_fechar", padrao: /\bpode(mos)? fechar\b/ },
  { nome: "fecha_pedido", padrao: /\bfecha (o|esse|este) pedido\b/ },
  {
    nome: "pode_emitir_pedido",
    padrao: /\bpode (emitir|gerar|mandar|enviar) (o )?pedido\b/,
  },
  { nome: "ja_pode_fechar", padrao: /\bja (pode|podemos) (fechar|emitir)\b/ },
];

/** Negacoes: presentes, o sinal NAO e emitido. */
const NEGACOES: ReadonlyArray<RegExp> = [
  /\bnao (pode|podemos|quero|vou|da) (fechar|emitir)\b/,
  /\bnao (e|eh) para fechar\b/,
  /\bnao fecha\b/,
  /\bainda nao\b/,
];

/**
 * Contexto que NAO e venda: `pode fechar a conta` fecha ticket de atendimento,
 * nao pedido. Sem esta guarda o vendedor seria acionado por engano — foi o caso
 * levantado no CORRIGIR de 15/12 01:17, item 4.
 */
const CONTEXTOS_NAO_VENDA: ReadonlyArray<RegExp> = [
  /\bfechar (a|o|essa|este|este) (conta|chamado|ticket|atendimento|suporte|caso|protocolo)\b/,
  /\bfecha (a|o) (conta|chamado|ticket|atendimento|suporte|caso|protocolo)\b/,
];

/** Objeto imediatamente depois do verbo: se nao for venda, o gatilho nao vale. */
const OBJETOS_NAO_VENDA: ReadonlyArray<RegExp> = [
  /^(a|o|essa|esse|este|esta|as|os) (conta|chamado|ticket|atendimento|suporte|caso|protocolo)\b/,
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
 * `null` cobre texto vazio, mensagem sem texto (midia), negacao explicita e
 * contexto que nao e venda.
 */
export function detectarPodeFechar(
  texto: string | null | undefined,
): string | null {
  if (!texto) return null;
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return null;
  for (const negacao of NEGACOES) {
    if (negacao.test(normalizado)) return null;
  }
  for (const contexto of CONTEXTOS_NAO_VENDA) {
    if (contexto.test(normalizado)) return null;
  }
  for (const gatilho of GATILHOS) {
    const achado = gatilho.padrao.exec(normalizado);
    if (!achado) continue;
    const resto = normalizado.slice(achado.index + achado[0].length).trim();
    if (OBJETOS_NAO_VENDA.some((objeto) => objeto.test(resto))) return null;
    return gatilho.nome;
  }
  return null;
}

export interface DepsAviso {
  fetchImpl?: typeof fetch;
  agora?: () => number;
  supabaseUrl?: string | null;
  serviceRoleKey?: string | null;
  segredo?: string | null;
}

/** Ultimo aviso aceito por telefone — evita 3 eventos se o cliente repetir a frase. */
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
 * Serializacao deterministica: chaves em ordem alfabetica (recursivo), arrays na
 * ordem, sem espacos. Objeto ciclico LANCA — a assinatura cobre exatamente estes
 * bytes e nao pode depender da ordem que o jsonb do banco escolher.
 */
export function corpoCanonico(valor: unknown): string {
  const emProfundidade = new Set<unknown>();
  const canonico = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return v;
    if (emProfundidade.has(v)) {
      throw new Error("corpoCanonico: referencia circular");
    }
    emProfundidade.add(v);
    try {
      if (Array.isArray(v)) return v.map(canonico);
      const ordenado: Record<string, unknown> = {};
      for (const chave of Object.keys(v as Record<string, unknown>).sort()) {
        ordenado[chave] = canonico((v as Record<string, unknown>)[chave]);
      }
      return ordenado;
    } finally {
      emProfundidade.delete(v);
    }
  };
  return JSON.stringify(canonico(valor));
}

/** HMAC-SHA256 do corpo, hex minusculo (64 caracteres), sem prefixo. */
export async function assinarCorpo(
  corpo: string,
  segredo: string,
): Promise<string> {
  const codificador = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    codificador.encode(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign(
    "HMAC",
    chave,
    codificador.encode(corpo),
  );
  return [...new Uint8Array(assinatura)].map((b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function sha256Hex(texto: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(texto),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * `event_id` estavel no formato uuid v5 derivado de `(connectionId, externalId)`:
 * a Meta reentrega o mesmo `wamid` em retry de webhook e o mesmo fato nao pode
 * virar dois eventos. Derivar do id da mensagem (em vez de `randomUUID`) tambem
 * torna reproduzivel a conferencia da outbox depois de um incidente.
 */
export async function chaveDoEvento(sinal: SinalPodeFechar): Promise<string> {
  const semente = `${sinal.connectionId}:${sinal.externalId}`;
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(semente)),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // versao 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${
    hex.slice(16, 20)
  }-${hex.slice(20)}`;
}

/**
 * Envelope do kit (RB-004): `{ evento_id, tipo, versao, origem, ocorrido_em,
 * ids, dados }`. `ids` fica vazio porque a entrada do webhook ainda nao carrega
 * identificador universal do contato — o telefone vai em `dados` e quem casa com
 * a carteira e o sistema dono (Singu/Champions).
 */
export function montarEnvelope(
  sinal: SinalPodeFechar,
  eventoId: string,
  gatilho: string,
): Record<string, unknown> {
  return {
    evento_id: eventoId,
    tipo: TIPO_EVENTO,
    versao: VERSAO_EVENTO,
    origem: ORIGEM_EVENTO,
    ocorrido_em: sinal.recebidoEm,
    ids: {},
    dados: {
      telefone: sinal.telefone,
      nome: sinal.nome,
      texto: sinal.texto,
      gatilho,
      external_id: sinal.externalId,
      connection_id: sinal.connectionId,
    },
  };
}

/**
 * Monta a linha de `public.outbox_events` (contrato do item 090). O corpo assinado
 * e a STRING canonica guardada em `payload.corpo`: depois que o jsonb reordenar as
 * chaves, o verificador ainda reconhece os bytes assinados.
 */
export async function montarLinhaDaOutbox(
  sinal: SinalPodeFechar,
  gatilho: string,
  segredo: string,
): Promise<{ linha: Record<string, unknown>; corpo: string }> {
  const eventoId = await chaveDoEvento(sinal);
  const corpo = corpoCanonico(montarEnvelope(sinal, eventoId, gatilho));
  return {
    corpo,
    linha: {
      origem: ORIGEM_EVENTO,
      event_id: eventoId,
      tipo: TIPO_EVENTO,
      payload: { corpo, gatilho },
      assinatura: await assinarCorpo(corpo, segredo),
      algoritmo: "sha256",
      tentativas: 0,
    },
  };
}

function cabecalhosRest(serviceRoleKey: string): Record<string, string> {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
  };
}

/**
 * Dead-letter: o evento nao pode existir, e isso precisa ser VISIVEL para a
 * operacao (tela de falhas de webhook), nao um `warn` no log da Edge que ninguem
 * le. Nunca lanca: o chamador e o caminho da entrada da mensagem.
 */
export async function registrarFalhaVisivel(opts: {
  url: string;
  serviceRoleKey: string;
  fetchImpl: typeof fetch;
  sinal: SinalPodeFechar;
  motivo: string;
}): Promise<boolean> {
  try {
    const corpoDoPayload = corpoCanonico(
      montarEnvelope(
        opts.sinal,
        await chaveDoEvento(opts.sinal),
        "nao_detectado",
      ),
    );
    const resposta = await opts.fetchImpl(
      `${opts.url}/rest/v1/webhook_failures`,
      {
        method: "POST",
        headers: {
          ...cabecalhosRest(opts.serviceRoleKey),
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          endpoint: ENDPOINT_DEAD_LETTER,
          event_type: TIPO_EVENTO,
          payload_truncated: { ...opts.sinal },
          payload_sha256: await sha256Hex(corpoDoPayload),
          error_message: opts.motivo.slice(0, 2000),
          retry_count: 0,
          resolved: false,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (resposta.ok) return true;
    await resposta.body?.cancel();
    return false;
  } catch {
    return false;
  }
}

export type StatusAviso =
  | "enfileirado"
  | "duplicado"
  | "sem_segredo"
  | "falhou";

export interface ResultadoAviso {
  status: StatusAviso;
  eventId?: string;
  motivo?: string;
  /** `true` quando a falha ficou registrada na dead-letter (visivel na tela). */
  visivel?: boolean;
}

/**
 * Emite o evento `cliente.sinalizou_fechamento` na outbox. Nunca lanca: o
 * resultado diz o que aconteceu, e toda falha que impede o evento de existir
 * tenta gravar a dead-letter.
 *
 * So marca o dedupe quando a outbox confirma a gravacao (2xx ou conflito
 * ignorado) — falha continua tentavel na proxima mensagem do mesmo cliente.
 */
export async function avisarFormalizacao(
  sinal: SinalPodeFechar,
  deps: DepsAviso = {},
): Promise<ResultadoAviso> {
  const url = deps.supabaseUrl !== undefined
    ? deps.supabaseUrl
    : lerEnv("SUPABASE_URL");
  const serviceRoleKey = deps.serviceRoleKey !== undefined
    ? deps.serviceRoleKey
    : lerEnv("SUPABASE_SERVICE_ROLE_KEY");
  const segredo = deps.segredo !== undefined
    ? deps.segredo
    : lerEnv(SEGREDO_ENV);
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const agora = (deps.agora ?? Date.now)();

  if (!url || !serviceRoleKey) {
    return {
      status: "falhou",
      motivo: "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY ausente",
    };
  }

  const anterior = ultimosAvisos.get(sinal.telefone);
  if (anterior !== undefined && agora - anterior < JANELA_DEDUPE_MS) {
    return {
      status: "duplicado",
      motivo: "mesmo telefone avisado ha menos de 30 min",
    };
  }

  if (!segredo || segredo.trim() === "") {
    const visivel = await registrarFalhaVisivel({
      url,
      serviceRoleKey,
      fetchImpl,
      sinal,
      motivo:
        `${SEGREDO_ENV} ausente — evento ${TIPO_EVENTO} nao gravado (fail-closed)`,
    });
    return {
      status: "sem_segredo",
      motivo: `${SEGREDO_ENV} ausente`,
      visivel,
      eventId: await chaveDoEvento(sinal),
    };
  }

  const gatilho = detectarPodeFechar(sinal.texto) ?? "nao_detectado";
  let linha: Record<string, unknown>;
  let corpo: string;
  let eventoId: string;
  try {
    const montado = await montarLinhaDaOutbox(sinal, gatilho, segredo);
    linha = montado.linha;
    corpo = montado.corpo;
    eventoId = String(linha.event_id);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    const visivel = await registrarFalhaVisivel({
      url,
      serviceRoleKey,
      fetchImpl,
      sinal,
      motivo: `montagem: ${motivo}`,
    });
    return { status: "falhou", motivo, visivel };
  }

  // Fail-closed: nunca grava assinatura que ela mesma nao confere.
  const confere = await assinarCorpo(corpo, segredo);
  if (confere !== linha.assinatura) {
    const visivel = await registrarFalhaVisivel({
      url,
      serviceRoleKey,
      fetchImpl,
      sinal,
      motivo:
        "assinatura nao confere com o corpo canonico ? evento nao gravado",
    });
    return {
      status: "falhou",
      motivo: "assinatura nao confere",
      visivel,
      eventId: eventoId,
    };
  }

  try {
    const resposta = await fetchImpl(
      `${url}/rest/v1/outbox_events?on_conflict=origem,event_id`,
      {
        method: "POST",
        headers: {
          ...cabecalhosRest(serviceRoleKey),
          Prefer: "return=minimal,resolution=ignore-duplicates",
        },
        body: JSON.stringify(linha),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (resposta.ok) {
      await resposta.body?.cancel();
      ultimosAvisos.set(sinal.telefone, agora);
      return { status: "enfileirado", eventId: eventoId };
    }
    const corpoDaResposta = (await resposta.text().catch(() => "")).replace(
      /\s+/g,
      " ",
    ).trim();
    const motivo = `HTTP ${resposta.status}${
      corpoDaResposta ? `:${corpoDaResposta.slice(0, 300)}` : ""
    }`;
    const visivel = await registrarFalhaVisivel({
      url,
      serviceRoleKey,
      fetchImpl,
      sinal,
      motivo,
    });
    return { status: "falhou", motivo, visivel, eventId: eventoId };
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    const visivel = await registrarFalhaVisivel({
      url,
      serviceRoleKey,
      fetchImpl,
      sinal,
      motivo: `rede: ${motivo}`,
    });
    return { status: "falhou", motivo, visivel, eventId: eventoId };
  }
}
