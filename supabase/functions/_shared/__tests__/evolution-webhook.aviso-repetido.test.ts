// O servidor do WhatsApp repete o aviso da mesma mensagem. O resultado final tem de ser o melhor das
// tentativas: arquivo guardado uma vez não volta a ser link, e a marca de "não guardado" sai quando
// uma repetição consegue guardar. Roda o webhook de verdade contra banco e Storage em memória.
import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleIncomingMessage, handleOutgoingWhatsAppMessage } from "../evolution-webhook-messages.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

interface Mensagem { id: string; media_url: string | null; media_meta: Record<string, unknown> | null; sender: string }

const LINK = "https://mmg.whatsapp.net/v/t62.7119-24/1_n.enc?oe=6950";
const PDF = btoa("%PDF-1.7\n" + "x".repeat(300));

function mundo() {
  const estado = { mensagem: null as Mensagem | null, storageNoAr: true, avisos: 0, emParalelo: false };
  const from = (tabela: string) => {
    let op = "select"; let valores: Record<string, unknown> = {}; let conta = false; let soConfere = false;
    const resposta = () => {
      if (tabela === "whatsapp_connections") return { data: { id: "con1" }, error: null };
      if (tabela === "contacts") return op === "select" ? { data: { id: "c1", phone: "5511988887777", assigned_to: "ag1" }, error: null } : { data: null, error: null };
      if (tabela === "user_roles") return { data: [{ user_id: "adm" }], error: null };
      if (tabela === "notifications") { if (op === "insert") estado.avisos += 1; return { data: null, error: null }; }
      if (tabela === "messages") {
        if (conta) return { data: null, count: 1, error: null };
        // `null` num filtro de pendência ("sending") não existe aqui: só a linha da mensagem importa.
        if (op === "select") return { data: pendencia || (soConfere && estado.emParalelo) ? null : estado.mensagem, error: null };
        if (op === "update" && estado.mensagem) Object.assign(estado.mensagem, valores);
        // Índice único (conexão, identificador, direção) com ignoreDuplicates.
        if (op === "upsert" && !estado.mensagem) estado.mensagem = { id: "m1", media_meta: null, media_url: String(valores.media_url), sender: "agent" };
        return { data: null, error: null };
      }
      return { data: null, error: null };
    };
    let pendencia = false;
    const q: Record<string, unknown> = {};
    for (const m of ["in", "is", "not", "or", "gte", "lte", "order", "limit", "neq", "like", "ilike", "range"]) q[m] = () => q;
    q.eq = (_k: string, v: unknown) => { if (v === "sending") pendencia = true; return q; };
    q.select = (c?: string, o?: { count?: string }) => { if (o?.count) conta = true; soConfere = c === "id"; return q; };
    for (const m of ["update", "insert", "upsert"]) q[m] = (v: Record<string, unknown>) => { op = m; valores = v; return q; };
    q.maybeSingle = () => Promise.resolve(resposta());
    q.single = q.maybeSingle;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(resposta()).then(ok);
    return q;
  };
  const client = {
    from,
    // Mesma regra da função do banco: a repetição troca media_url pelo que receber.
    rpc: (nome: string, a: Record<string, unknown>) => {
      if (nome !== "ingest_inbound_message") return Promise.resolve({ data: null, error: null });
      const existia = !!estado.mensagem;
      if (estado.mensagem) estado.mensagem.media_url = a.p_media_url as string;
      else estado.mensagem = { id: "m1", media_meta: null, media_url: a.p_media_url as string, sender: "contact" };
      return Promise.resolve({ error: null, data: [{ contact_id: "c1", contact_name: "x", assigned_to: "ag1", avatar_url: "https://x/storage/v1/a.jpg", contact_created: false, message_id: "m1", outcome: existia ? "updated" : "inserted" }] });
    },
    storage: { from: (b: string) => ({
      upload: () => Promise.resolve({ error: estado.storageNoAr ? null : { statusCode: "503", message: "fora do ar" } }),
      getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${b}/${p}` } }),
    }) },
  } as unknown as EvolutionDbClient;
  return { estado, client };
}

const dados = () => ({ message: { documentMessage: { url: LINK, mimetype: "application/pdf", fileName: "a.pdf" }, base64: PDF }, messageTimestamp: 1798300000 });
const recebe = (client: EvolutionDbClient) =>
  handleIncomingMessage(client, "PRINCIPAL", dados(), { remoteJid: "5511988887777@s.whatsapp.net", fromMe: false, id: "3EB0A1" }, "https://x.supabase.co", "k");
const envia = (client: EvolutionDbClient) =>
  handleOutgoingWhatsAppMessage(client, "PRINCIPAL", dados(), { remoteJid: "5511988887777@s.whatsapp.net", fromMe: true, id: "3EB0A1" });
const GUARDADO = /\/storage\/v1\/object\/public\/whatsapp-media\/c1\/document\/3EB0A1\.pdf$/;

for (const [direcao, avisa] of [["recebida", recebe], ["enviada pelo celular", envia]] as const) {
  Deno.test(`${direcao}: guardou, repetiu e falhou — o endereço guardado fica, sem marca nem aviso`, async () => {
    const { estado, client } = mundo();
    await avisa(client);
    assertMatch(estado.mensagem?.media_url ?? "", GUARDADO);
    estado.storageNoAr = false;
    await avisa(client);
    assertMatch(estado.mensagem?.media_url ?? "", GUARDADO);
    assertEquals([estado.mensagem?.media_meta, estado.avisos], [null, 0]);
  });

  Deno.test(`${direcao}: falhou, repetiu e guardou — entra o endereço e sai a marca, o resto fica`, async () => {
    const { estado, client } = mundo();
    estado.storageNoAr = false;
    await avisa(client);
    assertEquals(estado.mensagem?.media_url, LINK);
    assertEquals((estado.mensagem?.media_meta?.arquivo as { status: string }).status, "nao_guardado");
    assertEquals(estado.avisos, 1);
    estado.mensagem!.media_meta = { ...estado.mensagem!.media_meta, outra: 1 };
    estado.storageNoAr = true;
    // Na mensagem enviada pelo celular a repetição para na conferência de duplicidade; só passa
    // dali quando os dois avisos chegam juntos e nenhum vê a mensagem do outro.
    estado.emParalelo = true;
    await avisa(client);
    assertMatch(estado.mensagem?.media_url ?? "", GUARDADO);
    assertEquals(estado.mensagem?.media_meta, { outra: 1 });
  });
}
