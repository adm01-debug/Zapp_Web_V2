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

import type { EvolutionDbClient } from "./evolution-types.ts";
import { validarContrato } from "./promo-tarefas/contrato.ts";

export const TIPO_EVENTO = "cliente.sinalizou_fechamento";
export const VERSAO_EVENTO = 1;
export const ORIGEM_EVENTO = "zapp";

/**
 * O sinal ja nasce aderente ao contrato `cliente.sinalizou_fechamento@1`, que
 * proibe dado pessoal: NADA de texto da mensagem, telefone ou nome. So ids.
 *
 * Identificadores (medidos no banco, 15/12/2026):
 * - `mensagemId` = `messages.id` (uuid interno). NAO e o wamid: a Meta reentrega
 *   o mesmo wamid e o id interno e o que a trilha ja usa como chave.
 * - `conversaId` = `contacts.id`. O Zapp nao tem tabela `conversations` (a thread
 *   do WhatsApp e o contato) — e o id que abre a conversa no inbox.
 * - `conexaoId` = `whatsapp_connections.id` (nao o phone_number_id da Meta, que
 *   muda de dono quando a instancia e trocada).
 */
export interface SinalPodeFechar {
  mensagemId: string;
  conversaId: string;
  conexaoId: string;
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
 * Chave de negocio do evento: o registro do kit fixa `sinal:{zapp_mensagem_id}`.
 * O id interno da mensagem e unico e estavel, entao a reentrega da Meta nao
 * duplica o evento nem a tarefa do vendedor.
 */
export function chaveDeNegocio(sinal: SinalPodeFechar): string {
  return `sinal:${sinal.mensagemId}`;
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
    // `additionalProperties: false` no contrato: so gatilho, recebido_em e canal.
    p_dados: {
      gatilho,
      recebido_em: sinal.recebidoEm,
      canal: "whatsapp",
    },
    p_ids: {
      zapp_mensagem_id: sinal.mensagemId,
      zapp_conversa_id: sinal.conversaId,
      zapp_conexao_id: sinal.conexaoId,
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
  const publicacao = montarPublicacao(sinal, gatilho);
  try {
    // O banco nao valida JSON Schema na entrada: quem publica confere contra o
    // contrato registrado do kit (lanca se o tipo/versao nao estiver no kit).
    // Envelope fora do contrato e recusado pelo recebedor (modo `exigir`), entao
    // falhar aqui e visivel e barato.
    const conferencia = validarContrato(
      publicacao.p_tipo,
      publicacao.p_versao,
      { ids: publicacao.p_ids, dados: publicacao.p_dados },
    );
    if (!conferencia.ok) {
      return {
        status: "falhou",
        motivo: `contrato: ${conferencia.erros.join("; ")}`,
      };
    }
    const { data, error } = await chamar(publicacao);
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

/** Aviso antigo reenviado pelo WhatsApp (reconexao, historico) nao vira tarefa hoje. */
export const IDADE_MAXIMA_MS = 3 * 24 * 60 * 60 * 1000;

/** Subconjunto do cliente do Supabase usado aqui. */
type BancoPodeFechar = Pick<EvolutionDbClient, "from" | "rpc">;

interface MensagemGravada {
  id: string;
  contact_id: string | null;
  whatsapp_connection_id: string | null;
  created_at: string;
}

/**
 * Mensagem recebida pela Evolution -> sinal "pode fechar". A mensagem ja esta
 * gravada: os ids do contrato sao lidos dela pelo id do WhatsApp. Grupo e
 * remetente sem telefone nao tem linha em `messages`, entao nao geram sinal.
 *
 * Nunca lanca. O desfecho fica em `pode_fechar_sinais`, a mesma trilha do
 * webhook da Meta; reentrega do aviso nao duplica (chave de negocio no kit e
 * `external_id` unico na trilha).
 */
export async function sinalizarPodeFechar(
  db: BancoPodeFechar,
  externalId: string,
  texto: string | null | undefined,
  agoraMs: number = Date.now(),
): Promise<ResultadoPublicacao | null> {
  const gatilho = detectarPodeFechar(texto);
  if (!gatilho) return null;
  try {
    const { data: linha, error: mensagemErro } = await db.from("messages")
      .select("id, contact_id, whatsapp_connection_id, created_at")
      .eq("external_id", externalId).eq("sender", "contact").maybeSingle();
    if (mensagemErro) throw new Error(mensagemErro.message);
    const mensagem = linha as MensagemGravada | null;
    if (!mensagem?.contact_id || !mensagem.whatsapp_connection_id) return null;
    if (agoraMs - Date.parse(mensagem.created_at) > IDADE_MAXIMA_MS) return null;

    const { data: contato, error: contatoErro } = await db.from("contacts")
      .select("phone").eq("id", mensagem.contact_id).maybeSingle();
    if (contatoErro) throw new Error(contatoErro.message);

    const recebidoEm = new Date(mensagem.created_at).toISOString();
    const resultado = await publicarSinalPodeFechar(
      {
        mensagemId: mensagem.id,
        conversaId: mensagem.contact_id,
        conexaoId: mensagem.whatsapp_connection_id,
        recebidoEm,
      },
      gatilho,
      async (parametros) => {
        const { data, error } = await db.rpc("eventos_publicar", { ...parametros });
        return { data, error };
      },
    );
    if (resultado.status !== "publicado") {
      console.warn("[PODE_FECHAR] sinal nao publicado", {
        externalId,
        status: resultado.status,
        motivo: resultado.motivo ?? null,
      });
    }
    const { error: trilhaErro } = await db.from("pode_fechar_sinais").upsert({
      external_id: externalId,
      mensagem_id: mensagem.id,
      conversa_id: mensagem.contact_id,
      telefone: contato?.phone ?? "",
      connection_id: mensagem.whatsapp_connection_id,
      gatilho,
      texto: texto ?? "",
      status: resultado.status,
      evento_id: resultado.eventoId ?? null,
      motivo: resultado.motivo ?? null,
      recebido_em: recebidoEm,
    }, { onConflict: "external_id", ignoreDuplicates: true });
    if (trilhaErro) {
      console.error("[PODE_FECHAR] trilha nao gravada", { externalId, erro: trilhaErro.message });
    }
    return resultado;
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    console.error("[PODE_FECHAR] erro inesperado", { externalId, motivo });
    return { status: "falhou", motivo };
  }
}
