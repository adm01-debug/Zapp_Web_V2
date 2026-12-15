/**
 * "Pode fechar" do cliente no WhatsApp -> EVENTO do kit de eventos (promo-tarefas).
 *
 * Contrato (K7 do manual; ordem do coordenador, mural 15/12/2026): venda fechada e
 * SEMPRE por e-mail e quem formaliza e o Champions. O Zapp e so o canal onde o
 * cliente responde "pode fechar": ele NAO formaliza, NAO cria pedido e NAO envia
 * e-mail. Aqui o sinal vira UM evento na outbox do kit
 * (`cliente.sinalizou_fechamento`); quem transforma isso em tarefa do vendedor
 * responsavel (carteira do Singu) e o recebedor do Champions.
 *
 * Por que evento e nao POST direto: o kit entrega assinado (HMAC), com backoff,
 * idempotencia por chave de negocio, destino configurado em banco e fila de saude.
 * Sem destino ativo o publish NAO perde o fato: grava em `evento_publicacao_falha`
 * (`sem_destino`) e a falha aparece em `evento_fila_saude`. Nada de silencio.
 *
 * A deteccao e conservadora e foi MEDIDA em producao (15/12/2026): 15 mensagens de
 * cliente em 90 dias casaram com os gatilhos; 1 era condicional ("se for sem
 * gravacao pode fechar") -> 6,7% de falso positivo, tratado pela regra CONDICIONAIS.
 * Ver docs/integracoes/pode-fechar-formalizacao.md.
 */

export const TIPO_EVENTO = "cliente.sinalizou_fechamento";
export const VERSAO_EVENTO = 1;
export const ORIGEM_EVENTO = "zapp";

export interface SinalPodeFechar {
  telefone: string;
  nome: string | null;
  texto: string;
  externalId: string;
  connectionId: string;
  recebidoEm: string;
}

/** Gatilhos aceitos, avaliados sobre o texto normalizado. */
export const GATILHOS: ReadonlyArray<{ nome: string; padrao: RegExp }> = [
  // Ordem = especificidade: "ja pode fechar" e um gatilho proprio antes do
  // generico "pode fechar".
  { nome: "ja_pode_fechar", padrao: /\bja (pode|podemos) (fechar|emitir)\b/ },
  { nome: "fecha_pedido", padrao: /\bfecha (o|esse|este) pedido\b/ },
  {
    nome: "pode_emitir_pedido",
    padrao: /\bpode (emitir|gerar|mandar|enviar) (o )?pedido\b/,
  },
  { nome: "pode_fechar", padrao: /\bpode(mos)? fechar\b/ },
];

/** Negacoes: presentes, o sinal NAO e emitido. */
export const NEGACOES: ReadonlyArray<RegExp> = [
  /\bnao (pode|podemos|quero|vou|da) (fechar|emitir)\b/,
  /\bnao (e|eh) para fechar\b/,
  /\bnao fecha\b/,
  /\bainda nao\b/,
];

/**
 * Condicionais: o cliente descreve uma hipotese, nao pede o fechamento agora.
 * Caso real de producao (14/12/2026) que motivou a regra: "Se for sem gravacao
 * pode fechar o pedido direto aqui pelo site: ...".
 */
export const CONDICIONAIS: ReadonlyArray<RegExp> = [
  // "se for sem gravacao pode fechar o pedido..." = hipotese, nao pedido.
  // "me confirma se podemos fechar" segue valendo como sinal: nao ha condicao
  // de valor, o cliente esta pedindo confirmacao.
  /\bse (for|nao for|der|nao der|sair|ficar)\b/,
  /\bcaso\b[^.]{0,40}\bpode(mos)? fechar\b/,
];

/**
 * Contexto que NAO e venda: o cliente pede para encerrar o atendimento, o
 * chamado ou o ticket, nao o pedido. Sem esta guarda "pode fechar a conta"
 * acordava o vendedor por um ticket.
 */
export const CONTEXTOS_NAO_VENDA: ReadonlyArray<RegExp> = [
  /\bfechar (a|o|essa|esse|este|esta|as|os) (conta|chamado|ticket|atendimento|suporte|caso|protocolo)\b/,
  /\bfecha (a|o|essa|esse|este|esta|as|os) (conta|chamado|ticket|atendimento|suporte|caso|protocolo)\b/,
  /\b(emitir|gerar|mandar|enviar) (o )?(boleto|nota|nf|nfe)\b/,
];

/** Objeto imediatamente depois do verbo: se nao for venda, o gatilho nao vale. */
export const OBJETOS_NAO_VENDA: ReadonlyArray<RegExp> = [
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
 * `null` cobre texto vazio, mensagem sem texto (midia), negacao explicita,
 * condicional e contexto que nao e venda (fechar conta/chamado/ticket).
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
  for (const condicional of CONDICIONAIS) {
    if (condicional.test(normalizado)) return null;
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

/**
 * Chave de negocio do evento (obrigatoria no kit, unica por tipo): o id da
 * mensagem no WhatsApp e unico e estavel, entao a reentrega da Meta nao duplica
 * o evento nem a tarefa do vendedor.
 */
export function chaveDeNegocio(sinal: SinalPodeFechar): string {
  return `mensagem:${sinal.externalId}`;
}

export interface ParametrosPublicacao {
  p_tipo: string;
  p_origem: string;
  p_dados: Record<string, unknown>;
  p_ids: Record<string, unknown>;
  p_chave_unica: string;
  p_versao: number;
}

/** Chamada do RPC `eventos_publicar` (service_role). Injetada: testavel sem banco. */
export type ChamarEventosPublicar = (
  parametros: ParametrosPublicacao,
) => Promise<{ data: unknown; error: { message: string } | null }>;

export type StatusPublicacao = "publicado" | "sem_destino" | "falhou";

export interface ResultadoPublicacao {
  status: StatusPublicacao;
  eventoId?: string | null;
  motivo?: string;
}

export function montarPublicacao(
  sinal: SinalPodeFechar,
  gatilho: string,
): ParametrosPublicacao {
  return {
    p_tipo: TIPO_EVENTO,
    p_origem: ORIGEM_EVENTO,
    p_versao: VERSAO_EVENTO,
    p_chave_unica: chaveDeNegocio(sinal),
    p_dados: {
      texto: sinal.texto,
      gatilho,
      telefone: sinal.telefone,
      nome: sinal.nome,
      recebido_em: sinal.recebidoEm,
      conexao_id: sinal.connectionId,
      canal: "whatsapp",
    },
    p_ids: {
      zapp_mensagem_external_id: sinal.externalId,
      zapp_telefone: sinal.telefone,
      zapp_conexao_id: sinal.connectionId,
    },
  };
}

/**
 * Publica o sinal no kit. Nunca lanca: a ingestao da mensagem ja aconteceu e o
 * webhook nao pode virar 500 (a Meta reenviaria o lote).
 *
 * - `publicado`: evento na outbox, entrega assinada a caminho;
 * - `sem_destino`: nenhum destino ativo assina o tipo; o kit guardou o fato em
 *   `evento_publicacao_falha` e ele aparece em `evento_fila_saude`;
 * - `falhou`: o RPC recusou/estourou; o motivo vai para o log e para
 *   `pode_fechar_sinais` (a pendencia fica visivel, nao silenciosa).
 */
export async function publicarSinalPodeFechar(
  sinal: SinalPodeFechar,
  gatilho: string,
  chamar: ChamarEventosPublicar,
): Promise<ResultadoPublicacao> {
  try {
    const { data, error } = await chamar(montarPublicacao(sinal, gatilho));
    if (error) return { status: "falhou", motivo: error.message };
    const eventoId = typeof data === "string" && data.trim() !== ""
      ? data
      : null;
    if (!eventoId) return { status: "sem_destino", eventoId: null };
    return { status: "publicado", eventoId };
  } catch (erro) {
    return {
      status: "falhou",
      motivo: erro instanceof Error ? erro.message : String(erro),
    };
  }
}
