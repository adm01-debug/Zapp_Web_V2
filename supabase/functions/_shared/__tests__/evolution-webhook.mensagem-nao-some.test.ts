// Mensagem de cliente não some. Percorre o caminho real: aviso do servidor em Go → tradução →
// interpretação → gravação, contra banco em memória. Cada tipo tem de terminar na conversa, na lista
// de falhas ou (aviso técnico do protocolo) no log com o nome.
import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { Buffer } from "node:buffer";
import { createCipheriv, createHash, createHmac, hkdfSync } from "node:crypto";
import { translateGoPayload } from "../evolution-go-adapter.ts";
import { handleIncomingMessage } from "../evolution-webhook-messages.ts";
import { REMOVED_ATTACHMENT } from "../large-webhook-body.ts";
import { forgetLearnedLids } from "../lid-held-messages.ts";
import { classifyUnreadMessage, openEnvelopes, originalRecord } from "../unread-message-kinds.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

type Linha = Record<string, unknown>;

function mundo(lids: Record<string, string> = {}) {
  forgetLearnedLids();
  const estado = { mensagens: [] as Linha[], falhas: [] as Linha[], rpcs: [] as string[], esperaCheia: false, falhaEm: [] as string[], avisos: [] as Linha[], aoGuardar: (): void => {} };
  const from = (tabela: string) => {
    let op = "select"; let valores: Linha = {}; const filtro: Linha = {}; let limite = 1_000;
    const resposta = (): { data: unknown; error: null } => {
      if (tabela === "whatsapp_connections") return { data: { id: "con1" }, error: null };
      if (tabela === "contacts") return { data: { id: "c1", assigned_to: "ag1" }, error: null };
      if (tabela === "contact_identity_map") {
        if (estado.falhaEm.includes(op)) { if (op === "upsert") throw new Error("rede"); return { data: null, error: { code: "08006" } as unknown as null }; }
        if (op === "upsert") lids[String(valores.lid)] = String(valores.jid);
        return { data: op === "select" && lids[String(filtro.lid)] ? { jid: lids[String(filtro.lid)] } : null, error: null };
      }
      if (tabela === "webhook_failures") {
        if (op === "insert" && estado.esperaCheia) return { data: null, error: { code: "53300", message: "sem conexao" } as unknown as null };
        if (op === "insert") estado.falhas.push({ id: `f${estado.falhas.length + 1}`, resolved: false, ...valores });
        const alvo = estado.falhas.find((f) => f.id === filtro.id || f.external_id === filtro.external_id);
        if (op === "update" && alvo) Object.assign(alvo, valores);
        if (op !== "select") return { data: null, error: null };
        const lid = filtro["replay_payload->>p_lid"];
        return lid ? { data: estado.falhas.filter((f) => !f.resolved && (f.replay_payload as Linha | null)?.p_lid === lid).slice(0, limite), error: null } : { data: alvo ?? null, error: null };
      }
      if (tabela === "messages") {
        const alvo = estado.mensagens.find((m) => m.id === filtro.id || m.external_id === filtro.external_id);
        if (op === "update" && alvo) Object.assign(alvo, valores);
        return { data: op === "select" ? alvo ?? null : null, error: null };
      }
      if (tabela === "user_roles") return { data: [{ user_id: "adm" }], error: null };
      if (tabela === "profiles") return { data: filtro.id === "ag1" ? { user_id: "atendente" } : null, error: null };
      if (tabela === "notifications" && op === "insert") {
        if (estado.avisos.some((a) => a.user_id === valores.user_id && a.dedupe_key === valores.dedupe_key)) return { data: null, error: { code: "23505" } as unknown as null };
        estado.avisos.push(valores);
      }
      return { data: [], error: null };
    };
    const q: Record<string, unknown> = {};
    for (const m of ["select", "in", "is", "not", "or", "gte", "lte", "order", "neq", "range"]) q[m] = () => q;
    q.limit = (n: number) => { limite = n; return q; };
    q.eq = (k: string, v: unknown) => { filtro[k] = v; return q; };
    for (const m of ["update", "insert", "upsert"]) q[m] = (v: Linha) => { op = m; valores = v; return q; };
    q.maybeSingle = () => Promise.resolve(resposta());
    q.single = q.maybeSingle;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(resposta()).then(ok);
    return q;
  };
  const client = {
    from,
    rpc: (nome: string, a: Linha) => {
      estado.rpcs.push(nome);
      if (nome !== "ingest_inbound_message") return Promise.resolve({ data: null, error: null });
      if (estado.falhaEm.includes(String(a.p_external_id))) return Promise.resolve({ data: null, error: { code: "08006", message: "caiu" } });
      const antes = estado.mensagens.find((m) => m.external_id === a.p_external_id);
      if (antes) antes.content = a.p_content;
      else estado.mensagens.push({ id: `m${estado.mensagens.length + 1}`, external_id: a.p_external_id, content: a.p_content, tipo: a.p_message_type, telefone: a.p_phone, media_url: a.p_media_url, quando: a.p_created_at, media_meta: { outra: 1 } });
      const id = (antes ?? estado.mensagens.at(-1))!.id;
      return Promise.resolve({ error: null, data: [{ contact_id: "c1", contact_name: "x", assigned_to: "ag1", avatar_url: "https://x/storage/v1/a.jpg", contact_created: false, message_id: id, outcome: antes ? "updated" : "inserted" }] });
    },
    storage: { from: (b: string) => ({
      upload: () => { estado.aoGuardar(); return Promise.resolve({ error: null }); },
      getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${b}/${p}` } }),
    }) },
  } as unknown as EvolutionDbClient;

  /** Aviso como o servidor manda, do evento até a conversa. */
  const chega = async (message: Linha | undefined, extra: { id?: string; chat?: string; evento?: Linha } = {}) => {
    const traduzido = translateGoPayload({
      event: "Message", instanceName: "PRINCIPAL",
      data: { Info: { ID: extra.id ?? "CA31", Chat: extra.chat ?? "5511988887777@s.whatsapp.net", IsFromMe: false, Timestamp: "2026-12-26T18:02:29Z" }, Message: message, ...extra.evento },
    }) as { data: Linha & { key: { id: string; remoteJid: string; fromMe: boolean } } };
    return await handleIncomingMessage(client, "PRINCIPAL", traduzido.data, traduzido.data.key, "https://x.supabase.co", "k");
  };
  return { estado, chega };
}
const SO_GRAVOU = ["ingest_inbound_message"];
const JPG = btoa("\xFF\xD8\xFF\xE0" + "x".repeat(300));
const PDF = btoa("%PDF-1.7\n" + "x".repeat(300));

Deno.test("texto em modelo com botões (empresa pela API oficial) entra com o texto que o celular mostra", async () => {
  const casos: Linha[] = [
    { templateMessage: { Format: { HydratedFourRowTemplate: { Title: { HydratedTitleText: "Pedido 10" }, hydratedContentText: "Seu pedido saiu.", hydratedFooterText: "Loja", hydratedButtons: [{ text: "Ver" }] } }, contextInfo: { quotedMessage: { conversation: "citada" } } } },
    { templateMessage: { hydratedTemplate: { hydratedTitleText: "Pedido 10", hydratedContentText: "Seu pedido saiu.", hydratedFooterText: "Loja" } } },
  ];
  for (const caso of casos) {
    const { estado, chega } = mundo();
    await chega(caso);
    assertEquals(estado.mensagens[0].content, "[modelo com botões]\nPedido 10\nSeu pedido saiu.\nLoja");
    assertEquals(estado.mensagens[0].tipo, "text");
  }
  const { estado, chega } = mundo();
  await chega({ interactiveMessage: { header: { title: "Fatura" }, body: { text: "Vence hoje" }, InteractiveMessage: { nativeFlowMessage: { buttons: [{ name: "pix", text: "não é corpo" }] } } } });
  await chega({ buttonsMessage: { Header: { Text: "Olá" }, contentText: "Escolha", buttons: [{ text: "Sim" }] } }, { id: "B2" });
  assertEquals(estado.mensagens.map((m) => m.content), ["[mensagem interativa]\nFatura\nVence hoje", "[mensagem com botões]\nOlá\nEscolha"]);
});

Deno.test("produto e pedido do catálogo entram com nome e recado", async () => {
  const { estado, chega } = mundo();
  await chega({ productMessage: { product: { productID: "9", title: "Caneca 300 ml", description: "Branca", productImage: { jpegThumbnail: "x".repeat(9000) } }, businessOwnerJID: "55@s.whatsapp.net" } });
  await chega({ orderMessage: { orderTitle: "Carrinho", message: "Quero 200", itemCount: 2 } }, { id: "B2" });
  assertEquals(estado.mensagens.map((m) => m.content), ["[produto do catálogo]\nCaneca 300 ml\nBranca", "[pedido pelo catálogo]\nCarrinho\nQuero 200"]);
  const original = (estado.mensagens[0].media_meta as { original: Linha }).original as { tipo: string; reconhecida: boolean; bruto: { productMessage: { product: Linha } } };
  assertEquals([original.tipo, original.reconhecida, original.bruto.productMessage.product.productID], ["productMessage", true, "9"]);
  assertEquals(original.bruto.productMessage.product.productImage, { jpegThumbnail: "[9000 caracteres]" });
  assertEquals((estado.mensagens[0].media_meta as Linha).outra, 1);
});

Deno.test("imagem, áudio, vídeo e documento dentro de invólucro novo entram como o que são", async () => {
  const envolve = (nome: string, message: Linha, base64: string) => ({ [nome]: { message }, base64 });
  const casos: [Linha, string][] = [
    [envolve("groupMentionedMessage", { imageMessage: { mimetype: "image/jpeg", url: "https://mmg.whatsapp.net/1" } }, JPG), "image"],
    [envolve("botInvokeMessage", { audioMessage: { mimetype: "audio/ogg" } }, btoa("OggS" + "x".repeat(300))), "audio"],
    [envolve("statusMentionMessage", { documentMessage: { mimetype: "application/pdf", fileName: "a.pdf" } }, PDF), "document"],
    [{ ptvMessage: { mimetype: "video/mp4" }, base64: btoa("\0\0\0\x18ftypmp42" + "x".repeat(300)) }, "video"],
    [envolve("botInvokeMessage", { conversation: "texto por dentro" }, ""), "text"],
  ];
  for (const [mensagem, tipo] of casos) {
    const { estado, chega } = mundo();
    await chega(mensagem);
    assertEquals([estado.mensagens.length, estado.mensagens[0]?.tipo], [1, tipo]);
    if (tipo !== "text") assertMatch(String(estado.mensagens[0].media_url), /\/storage\/v1\//);
  }
});

Deno.test("o que ninguém entende entra como não reconhecida, com o bruto guardado e sem acionar robô", async () => {
  const { estado, chega } = mundo();
  await chega({ tipoInventadoMessage: { campo: "valor" }, messageContextInfo: { x: 1 }, base64: "A".repeat(50) });
  await chega(undefined, { id: "V1", evento: { UnavailableType: "view_once" } });
  assertEquals(estado.mensagens.map((m) => m.content), [
    "Mensagem não reconhecida, veja no celular (tipo: tipoInventadoMessage)",
    "Mensagem não reconhecida, veja no celular (visualização única)",
  ]);
  const original = (estado.mensagens[0].media_meta as { original: Linha }).original;
  assertEquals([original.reconhecida, original.bruto], [false, { tipoInventadoMessage: { campo: "valor" }, messageContextInfo: { x: 1 } }]);
  assertEquals(estado.rpcs, [...SO_GRAVOU, ...SO_GRAVOU]);
  assertEquals(estado.falhas.length, 0);
});

Deno.test("aviso repetido da mensagem não reconhecida não cria outra", async () => {
  const { estado, chega } = mundo();
  for (let i = 0; i < 2; i += 1) await chega({ tipoInventadoMessage: { campo: 1 } });
  assertEquals(estado.mensagens.length, 1);
});

Deno.test("aviso técnico do protocolo não vira linha na conversa nem falha", async () => {
  const { estado, chega } = mundo();
  const tecnicos: Linha[] = [
    { senderKeyDistributionMessage: { groupID: "g" }, messageContextInfo: {} }, { albumMessage: { expectedImageCount: 5 } },
    { pollUpdateMessage: { vote: {} } }, { secretEncryptedMessage: {} },
    // Versão em alta de uma foto que já chegou: abrir mostraria a mesma foto duas vezes.
    { associatedChildMessage: { message: { imageMessage: { url: "https://mmg.whatsapp.net/1" } } } },
  ];
  for (const tecnico of tecnicos) assertEquals((await chega(tecnico)).ok, true);
  assertEquals([estado.mensagens.length, estado.falhas.length], [0, 0]);
});

Deno.test("invólucro de nome desconhecido vale pelo que tem dentro", async () => {
  const { estado, chega } = mundo();
  await chega({ botForwardedMessage: { message: { conversation: "encaminhada" } } }, { id: "G1" });
  await chega({ ephemeralMessage: { message: { nomeNovoMessage: { message: { extendedTextMessage: { text: "dois níveis" } } } } } }, { id: "G2" });
  await chega({ commentMessage: { message: { conversation: "comentário" }, targetMessageKey: {} } }, { id: "G3" });
  await chega({ editedMessage: { message: { protocolMessage: { type: 14 } } } }, { id: "G4" });
  await chega({ groupStatusMentionMessage: { message: { protocolMessage: {} } } }, { id: "G5" });
  for (const no of ["limitSharingMessage", "chat", "eventCoverImage", "pollCreationOptionImageMessage"]) await chega({ [no]: { message: { imageMessage: {} } } }, { id: no });
  assertEquals(estado.mensagens.map((m) => m.content), ["encaminhada", "dois níveis", "comentário"]);
  assertEquals(estado.falhas.length, 0);
});

Deno.test("texto que acompanha aviso técnico não se perde", async () => {
  const { estado, chega } = mundo();
  await chega({ senderKeyDistributionMessage: {}, conversation: "bom dia" });
  assertEquals(estado.mensagens[0].content, "bom dia");
});

Deno.test("mensagem sem nada dentro fica na lista de falhas, sem linha fantasma", async () => {
  const { estado, chega } = mundo();
  await chega({ messageContextInfo: { deviceListMetadata: {} } }, { id: "X9" });
  assertEquals(estado.mensagens.length, 0);
  assertEquals([estado.falhas.length, estado.falhas[0].external_id, estado.falhas[0].replay_payload], [1, "X9", null]);
  await chega({ conversation: "" }, { id: "X10" });
  await chega({ extendedTextMessage: { text: "" } }, { id: "X11" });
  assertEquals([estado.mensagens.length, estado.falhas.length], [0, 3]);
});

const LID = "129700111222333@lid";

Deno.test("remetente só com LID já conhecido entra direto na conversa do telefone", async () => {
  const { estado, chega } = mundo({ [LID]: "5511988887777@s.whatsapp.net" });
  await chega({ conversation: "oi" }, { chat: LID });
  assertEquals([estado.mensagens[0].telefone, estado.falhas.length], ["5511988887777", 0]);
});

Deno.test("LID sem telefone: o texto espera inteiro e entra, na hora original, quando o telefone aparece", async () => {
  const { estado, chega } = mundo();
  await chega({ conversation: "quero 500 canecas" }, { chat: LID, id: "L1" });
  await chega({ conversation: "quero 500 canecas" }, { chat: LID, id: "L1" }); // aviso repetido
  await chega({ documentMessage: { fileName: "arte.pdf", mimetype: "application/pdf" }, base64: PDF }, { chat: LID, id: "L2" });
  assertEquals([estado.mensagens.length, estado.falhas.length], [0, 2]);
  assertEquals((estado.falhas[0].replay_payload as Linha).p_content, "quero 500 canecas");
  // O diagnóstico que o painel mostra continua sem texto nem identificador da pessoa.
  assertEquals(/canecas|129700/.test(JSON.stringify(estado.falhas[0].payload_truncated)), false);

  await chega({ conversation: "bom dia" }, { id: "N1", evento: { Info: { ID: "N1", Chat: "5511988887777@s.whatsapp.net", SenderAlt: "129700111222333:7@lid", IsFromMe: false, Timestamp: "2026-12-27T10:00:00Z" } } });
  assertEquals(estado.mensagens.map((m) => [m.external_id, m.content, m.telefone]), [
    ["L1", "quero 500 canecas", "5511988887777"], ["L2", "arte.pdf", "5511988887777"], ["N1", "bom dia", "5511988887777"],
  ]);
  assertEquals(estado.mensagens[0].quando, "2026-12-26T18:02:29.000Z");
  assertMatch(String(estado.mensagens[1].media_url), /\/storage\/v1\/object\/public\/whatsapp-media\/document\/L2\.pdf$/);
  assertEquals(estado.falhas.map((f) => f.resolved), [true, true]);

  // Nada é entregue duas vezes, e a mesma mensagem reenviada com telefone não duplica.
  forgetLearnedLids();
  await chega({ conversation: "quero 500 canecas" }, { id: "L1", evento: { Info: { ID: "L1", Chat: "5511988887777@s.whatsapp.net", SenderAlt: LID, IsFromMe: false } } });
  assertEquals(estado.mensagens.length, 3);
});

Deno.test("se nem a espera couber, o servidor do WhatsApp é avisado para reenviar", async () => {
  const { estado, chega } = mundo();
  estado.esperaCheia = true;
  assertEquals(await chega({ conversation: "oi" }, { chat: LID }), { ok: false, retryable: true });
});

Deno.test("grupo continua fora, sem encher a lista de falhas", async () => {
  const { estado, chega } = mundo();
  await chega({ conversation: "oi" }, { chat: "120363000000000001@g.us" });
  assertEquals([estado.mensagens.length, estado.falhas.length], [0, 0]);
});

Deno.test("bruto grande demais guarda só os nomes dos nós", () => {
  const mensagem = { tipoInventadoMessage: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`c${i}`, "x".repeat(3000)])) };
  const lida = classifyUnreadMessage(openEnvelopes(mensagem));
  assertEquals(originalRecord(lida, mensagem).bruto, { nos: ["tipoInventadoMessage"] });
});

Deno.test("a mensagem já está gravada quando o anexo começa a ser guardado", async () => {
  const { estado, chega } = mundo();
  let gravadas = -1; let marca: unknown;
  estado.aoGuardar = () => { gravadas = estado.mensagens.length; marca = (estado.mensagens[0]?.media_meta as Linha)?.arquivo; };
  await chega({ documentMessage: { fileName: "a.pdf", mimetype: "application/pdf", url: "https://mmg.whatsapp.net/1" }, base64: PDF });
  assertEquals([gravadas, marca], [1, undefined]);
  assertMatch(String(estado.mensagens[0].media_url), /\/whatsapp-media\/c1\/document\/CA31\.pdf$/);
});

Deno.test("arquivo pesado é marcado antes de tentar, e a marca sai quando ele fica guardado", async () => {
  const { estado, chega } = mundo();
  let marca: unknown;
  estado.aoGuardar = () => { marca = ((estado.mensagens[0]?.media_meta as Linha)?.arquivo as Linha)?.motivo; };
  await chega({ documentMessage: { fileName: "a.pdf", mimetype: "application/pdf" }, base64: btoa("%PDF-1.7\n" + "x".repeat(21_500_000)) });
  assertEquals(marca, "arquivo_grande");
  assertEquals(estado.mensagens[0].media_meta, { outra: 1 });
});

Deno.test("aviso que chegou sem o anexo por ser grande: a mensagem entra marcada e nada é baixado de novo", async () => {
  const { estado, chega } = mundo();
  let tentou = false;
  estado.aoGuardar = () => { tentou = true; };
  await chega({ documentMessage: { fileName: "arte.cdr", mimetype: "application/octet-stream", url: "https://mmg.whatsapp.net/1" }, base64: REMOVED_ATTACHMENT });
  assertEquals([estado.mensagens[0].content, estado.mensagens[0].media_url, tentou], ["arte.cdr", "https://mmg.whatsapp.net/1", false]);
  assertEquals(((estado.mensagens[0].media_meta as Linha).arquivo as Linha).motivo, "arquivo_grande");
});

Deno.test("anexo grande com a chave no aviso: o arquivo vai para o Storage em fluxo e a mensagem fica com o endereço", async () => {
  const chave = new Uint8Array(32).fill(5);
  const claro = new TextEncoder().encode("%PDF-1.7 arte grande");
  const k = new Uint8Array(hkdfSync("sha256", chave, new Uint8Array(0), "WhatsApp Document Keys", 112));
  const c = createCipheriv("aes-256-cbc", k.subarray(16, 48), k.subarray(0, 16));
  const corpo = Buffer.concat([c.update(claro), c.final()]);
  const cifrado = Buffer.concat([corpo, createHmac("sha256", k.subarray(48, 80)).update(k.subarray(0, 16)).update(corpo).digest().subarray(0, 10)]);
  const { estado, chega } = mundo();
  const original = globalThis.fetch;
  const ambiente = Deno.env.get("SUPABASE_URL");
  let guardado = "";
  let marca: unknown = null;
  Deno.env.set("SUPABASE_URL", "https://p.supabase.co");
  globalThis.fetch = ((alvo: string | URL, init: RequestInit = {}) => {
    if (String(alvo).startsWith("https://mmg.whatsapp.net/")) return Promise.resolve(new Response(cifrado));
    if (init.method === "POST" && String(alvo).endsWith("/upload/resumable")) {
      marca = ((estado.mensagens[0]?.media_meta as Linha)?.arquivo as Linha)?.motivo;
      return Promise.resolve(new Response("", { status: 201, headers: { location: "/storage/v1/upload/resumable/1" } }));
    }
    if (init.method === "PATCH") { guardado = new TextDecoder().decode(init.body as Uint8Array); return Promise.resolve(new Response(null, { status: 204 })); }
    return Promise.resolve(new Response("{}", { status: 404 }));
  }) as typeof fetch;
  try {
    await chega({
      documentMessage: {
        fileName: "arte.pdf", mimetype: "application/pdf", URL: "https://mmg.whatsapp.net/1", fileLength: claro.length,
        mediaKey: Buffer.from(chave).toString("base64"), fileSHA256: createHash("sha256").update(claro).digest("base64"),
      },
      base64: REMOVED_ATTACHMENT,
    });
  } finally {
    globalThis.fetch = original;
    if (ambiente === undefined) Deno.env.delete("SUPABASE_URL"); else Deno.env.set("SUPABASE_URL", ambiente);
  }
  assertEquals([guardado, marca], ["%PDF-1.7 arte grande", "arquivo_grande"]);
  assertMatch(String(estado.mensagens[0].media_url), /\/storage\/v1\/.*\.pdf$/);
  assertEquals((estado.mensagens[0].media_meta as Linha | null)?.arquivo, undefined);
});

Deno.test("arquivo acima do limite: quem atende e o administrador são avisados uma vez, com o nome do arquivo", async () => {
  const { estado, chega } = mundo();
  const chave = btoa("k".repeat(32));
  const grande = {
    documentMessage: { fileName: "fachada.cdr", mimetype: "application/octet-stream", URL: "https://mmg.whatsapp.net/1", mediaKey: chave, fileSHA256: chave, fileLength: 130 * 1048576 },
    base64: REMOVED_ATTACHMENT,
  };
  await chega(grande, { id: "G1" });
  await chega(grande, { id: "G1" });
  assertEquals(((estado.mensagens[0].media_meta as Linha).arquivo as Linha).motivo, "arquivo_acima_do_limite");
  assertEquals(estado.avisos.map((a) => a.user_id), ["adm", "atendente"]);
  assertEquals(estado.avisos[1].message, 'O arquivo "fachada.cdr" (130 MB), de x, é grande demais e não ficou guardado no Zapp. Baixe pelo celular ou peça ao cliente por outro caminho, como e-mail ou link.');
  assertEquals(estado.avisos[1].metadata, { contact_id: "c1", contact_name: "x" });
});

const DO_TELEFONE = (id: string) => ({ id, evento: { Info: { ID: id, Chat: "5511988887777@s.whatsapp.net", SenderAlt: LID, IsFromMe: false, Timestamp: "2026-12-27T10:00:00Z" } } });

Deno.test("entrega que falhou é tentada de novo no aviso seguinte, na mesma instância", async () => {
  const { estado, chega } = mundo();
  await chega({ conversation: "primeira" }, { chat: LID, id: "L1" });
  estado.falhaEm = ["L1"];
  await chega({ conversation: "a" }, DO_TELEFONE("N1"));
  assertEquals(estado.mensagens.map((m) => m.external_id), ["N1"]);
  estado.falhaEm = [];
  await chega({ conversation: "b" }, DO_TELEFONE("N2"));
  assertEquals(estado.mensagens.map((m) => m.external_id), ["N1", "L1", "N2"]);
});

Deno.test("LID já aprendido que foi para a espera por falha de leitura é entregue no aviso seguinte", async () => {
  const { estado, chega } = mundo();
  await chega({ conversation: "a" }, DO_TELEFONE("N1"));
  estado.falhaEm = ["select"];
  await chega({ conversation: "na falha" }, { chat: LID, id: "L1" });
  assertEquals(estado.falhas.length, 1);
  estado.falhaEm = [];
  await chega({ conversation: "b" }, DO_TELEFONE("N2"));
  assertEquals(estado.mensagens.map((m) => m.external_id), ["N1", "L1", "N2"]);
});

Deno.test("queda de rede ao aprender o LID não derruba a mensagem que está chegando", async () => {
  const { estado, chega } = mundo();
  estado.falhaEm = ["upsert"];
  assertEquals((await chega({ conversation: "a" }, DO_TELEFONE("N1"))).ok, true);
  assertEquals(estado.mensagens.map((m) => m.external_id), ["N1"]);
});

Deno.test("mais de uma página esperando sai toda de uma vez", async () => {
  const { estado, chega } = mundo();
  for (let i = 0; i < 120; i += 1) await chega({ conversation: `m${i}` }, { chat: LID, id: `L${i}` });
  estado.falhaEm = ["L7"];
  await chega({ conversation: "a" }, DO_TELEFONE("N1"));
  assertEquals([estado.mensagens.length, estado.falhas.filter((f) => !f.resolved).length], [120, 1]);
});

Deno.test("conversa @lid com o telefone em SenderAlt entra direto e ensina o par", async () => {
  const { estado, chega } = mundo();
  await chega({ conversation: "oi" }, { id: "S1", evento: { Info: { ID: "S1", Chat: LID, SenderAlt: "5511988887777:3@s.whatsapp.net", IsFromMe: false } } });
  assertEquals([estado.mensagens[0].telefone, estado.falhas.length], ["5511988887777", 0]);
  await chega({ conversation: "sem telefone agora" }, { chat: LID, id: "S2" });
  assertEquals(estado.mensagens.map((m) => m.telefone), ["5511988887777", "5511988887777"]);
});

Deno.test("status e canal não viram conversa; lista de transmissão vira", async () => {
  const { estado, chega } = mundo();
  const de = (Chat: string, ID: string) => ({ id: ID, evento: { Info: { ID, Chat, Sender: "5511988887777@s.whatsapp.net", IsFromMe: false } } });
  await chega({ conversation: "meu status" }, de("status@broadcast", "B1"));
  await chega({ conversation: "novidade" }, de("120363000000000001@newsletter", "B2"));
  assertEquals([estado.mensagens.length, estado.falhas.length], [0, 0]);
  await chega({ conversation: "promoção para você" }, de("5511988887777-1@broadcast", "B3"));
  assertEquals(estado.mensagens.map((m) => [m.external_id, m.telefone]), [["B3", "5511988887777"]]);
});
