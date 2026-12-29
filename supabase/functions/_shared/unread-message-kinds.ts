// Mensagem que o interpretador não entende. O WhatsApp cria tipos novos o tempo todo (produto do
// catálogo, pedido, convite, evento, visualização única…) e o webhook descartava tudo que viesse sem
// texto conhecido: o cliente escreveu, e ninguém no Zapp ficou sabendo. Aqui cada mensagem tem um
// destino declarado:
//   - tem texto aproveitável → entra na conversa com esse texto;
//   - não tem              → entra como "mensagem não reconhecida, veja no celular", com o tipo;
//   - é aviso técnico      → não entra, e o log diz qual foi;
//   - chegou sem nada      → não vira linha fantasma, mas fica na lista de avisos com falha.
// O conteúdo bruto do que entrou assim fica em `messages.media_meta.original`, para releitura.
import { isRecord } from "./evolution-helpers.ts";

export const ORIGINAL_META_KEY = "original";

/** Acompanham qualquer mensagem; sozinhos não dizem nada. Nó de texto só chega aqui quando veio em branco. */
const CARRIER_NODES = new Set(["messageContextInfo", "base64", "mediaUrl", "conversation", "extendedTextMessage"]);

/**
 * Avisos do protocolo: nenhum celular mostra como mensagem nova. `associatedChildMessage` é a versão
 * em alta de uma foto que já chegou (abrir duplicaria a foto); ligação tem caminho próprio.
 */
const TECHNICAL_NODES = new Set([
  "protocolMessage", "senderKeyDistributionMessage", "fastRatchetKeySenderKeyDistributionMessage",
  "reactionMessage", "encReactionMessage", "pollUpdateMessage", "pinInChatMessage", "keepInChatMessage",
  "albumMessage", "associatedChildMessage", "secretEncryptedMessage", "encEventResponseMessage", "encCommentMessage",
  "callLogMesssage", "call", "bcallMessage", "scheduledCallEditMessage",
  "limitSharingMessage", "chat", "eventCoverImage", "pollCreationOptionImageMessage", "stickerSyncRmrMessage", "messageHistoryBundle", "messageHistoryNotice",
]);

const KIND_LABELS: Record<string, string> = {
  productMessage: "produto do catálogo",
  orderMessage: "pedido pelo catálogo",
  templateMessage: "modelo com botões",
  highlyStructuredMessage: "modelo com botões",
  buttonsMessage: "mensagem com botões",
  listMessage: "lista de opções",
  interactiveMessage: "mensagem interativa",
  groupInviteMessage: "convite de grupo",
  eventMessage: "evento",
  liveLocationMessage: "localização em tempo real",
  sendPaymentMessage: "pagamento",
  requestPaymentMessage: "cobrança",
  invoiceMessage: "fatura",
  placeholderMessage: "só aparece no celular principal",
  view_once: "visualização única",
};

/** O interpretador trata este por conta própria, com o nome do arquivo e a legenda de dentro. */
const KEEP_CLOSED = "documentWithCaptionMessage";

/**
 * Abre invólucros `{ <nome>: { message: {...} } }`, conhecidos ou não: a mensagem vale pelo que tem
 * dentro, e o WhatsApp cria nomes novos o tempo todo. Trata o recado em vídeo como vídeo. Mantém os nós
 * ao lado (`base64`, `mediaUrl`), que o servidor do WhatsApp põe no nível de fora.
 */
export function openEnvelopes(message: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  let node = message;
  for (let depth = 0; depth < 6 && node; depth += 1) {
    const current: Record<string, unknown> = node;
    const name = Object.keys(current).find((nodeName) =>
      nodeName !== KEEP_CLOSED && !TECHNICAL_NODES.has(nodeName) && isRecord(current[nodeName]) &&
      isRecord((current[nodeName] as Record<string, unknown>).message)
    );
    if (!name) break;
    const { [name]: envelope, ...siblings } = current;
    node = { ...siblings, ...((envelope as Record<string, unknown>).message as Record<string, unknown>) };
  }
  if (node && isRecord(node.ptvMessage) && !node.videoMessage) {
    const { ptvMessage, ...rest } = node;
    return { ...rest, videoMessage: ptvMessage };
  }
  return node;
}

/** Campos com o texto que o celular mostra, por tipo, na ordem em que ele mostra. */
const TEXT_FIELDS: Record<string, string[]> = {
  productMessage: ["title", "description", "body"],
  orderMessage: ["orderTitle", "message"],
  templateMessage: ["hydratedTitleText", "title", "hydratedContentText", "text", "hydratedFooterText"],
  highlyStructuredMessage: ["hydratedTitleText", "hydratedContentText", "hydratedFooterText"],
  buttonsMessage: ["text", "contentText", "footerText"],
  listMessage: ["title", "description", "footerText"],
  interactiveMessage: ["title", "text"],
  groupInviteMessage: ["groupName", "caption"],
  eventMessage: ["name", "description"],
  liveLocationMessage: ["caption"],
};

/** Mensagem citada, botões e opções não são o que a pessoa escreveu. */
const NOT_BODY = /^(contextinfo|messagecontextinfo|.*buttons?|nativeflowmessage|sections|cards)$/;

/**
 * Procura os campos em qualquer nível: o servidor em Go põe as escolhas do protocolo em nós com outro
 * nome e caixa (`Format.HydratedFourRowTemplate`, `Header.Text`), e a posição muda entre versões.
 */
function readableText(kind: string, node: unknown): string {
  const wanted = (TEXT_FIELDS[kind] ?? []).map((field) => field.toLowerCase());
  const found = new Map<string, string>();
  const visit = (value: unknown, depth: number): void => {
    if (!isRecord(value) || depth > 6) return;
    for (const [key, item] of Object.entries(value)) {
      const name = key.toLowerCase();
      if (typeof item === "string") {
        if (wanted.includes(name) && item.trim() && !found.has(name)) found.set(name, item.trim());
      } else if (!NOT_BODY.test(name)) {
        visit(item, depth + 1);
      }
    }
  };
  if (wanted.length > 0) visit(node, 0);
  return [...new Set(wanted.map((name) => found.get(name)).filter(Boolean))].join("\n");
}

export type UnreadMessage =
  | { destiny: "technical"; kind: string }
  | { destiny: "empty"; kind: string }
  | { destiny: "readable" | "unrecognized"; kind: string; content: string };

/** Decide o destino da mensagem que o interpretador devolveu vazia. */
export function classifyUnreadMessage(
  message: Record<string, unknown> | undefined,
  unavailableType?: unknown,
): UnreadMessage {
  const nodes = Object.keys(message ?? {}).filter((key) => !CARRIER_NODES.has(key) && message?.[key] != null);
  const kind = nodes.find((key) => !TECHNICAL_NODES.has(key));
  if (!kind && nodes.length > 0) return { destiny: "technical", kind: nodes[0] };

  const name = kind ?? (typeof unavailableType === "string" ? unavailableType : "");
  if (!name) return { destiny: "empty", kind: "vazia" };
  const label = KIND_LABELS[name];
  const body = kind ? readableText(kind, message?.[kind]) : "";
  if (body) return { destiny: "readable", kind: name, content: label ? `[${label}]\n${body}` : body };
  return {
    destiny: "unrecognized",
    kind: name,
    content: `Mensagem não reconhecida, veja no celular${label ? ` (${label})` : ` (tipo: ${name})`}`,
  };
}

const MAX_STRING = 4_000;
const MAX_RAW = 48_000;

/** Bruto sem binário: texto longo (miniatura, base64) vira tamanho; a estrutura fica inteira. */
function compact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > MAX_STRING ? `[${value.length} caracteres]` : value;
  if (value === null || typeof value !== "object") return value;
  if (depth > 12) return "[…]";
  if (Array.isArray(value)) return value.length > 200 ? `[${value.length} itens]` : value.map((item) => compact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).filter(([field]) => field !== "base64").map(([field, item]) => [field, compact(item, depth + 1)]),
  );
}

/** O que fica em `media_meta.original`. */
export function originalRecord(unread: UnreadMessage, message: Record<string, unknown> | undefined, now = new Date()) {
  const raw = compact(message ?? {});
  const fits = JSON.stringify(raw).length <= MAX_RAW;
  return {
    tipo: unread.kind,
    reconhecida: unread.destiny === "readable",
    em: now.toISOString(),
    bruto: fits ? raw : { nos: Object.keys(message ?? {}) },
  };
}
