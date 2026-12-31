// IA-108c: mensagem FROM_ME digitada no APARELHO grava a posse do atendente.
//
// O furo (docs/pendencias/disputa-bot-a-atendente-ia108.md): a posse só nascia de
// ação explícita na tela. Atendente respondendo no WhatsApp do celular, em conversa
// sem `assigned_to`, não pausava o robô L1 — o guard de `assigned_to` não cobre esse
// caso justamente porque não há atendente atribuído.
//
// O que fica travado aqui:
//   1. linha nova (sem 'sending' nossa, sem linha já gravada) = mensagem do aparelho
//      → `hold_conversation_from_device(contato, conexao, dono, 30)`;
//   2. eco de envio NOSSO (linha 'sending' encontrada) não grava posse — senão o robô
//      pausaria a si mesmo ao responder;
//   3. duplicata (linha já gravada com o mesmo external_id) não grava posse de novo;
//   4. falha da RPC não derruba o webhook nem impede a gravação da mensagem.
import { handleOutgoingWhatsAppMessage } from "../evolution-webhook-messages.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

function assertEquals<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message} — esperado ${JSON.stringify(expected)}, recebido ${JSON.stringify(actual)}`);
  }
}

type Row = Record<string, unknown>;

interface FakeOpts {
  /** `assigned_to` do contato resolvido. */
  assignedTo?: string | null;
  /** Erro devolvido pela RPC de posse. */
  posseErro?: { code?: string; message?: string } | null;
  /** Conexao devolvida por `whatsapp_connections`; `null` = instancia desconhecida. */
  connectionId?: string | null;
}

function makeDb(rows: Row[], opts: FakeOpts = {}) {
  const updates: Array<{ id: unknown; patch: Row }> = [];
  const inserts: Row[] = [];
  const rpcCalls: Array<{ nome: string; args?: Record<string, unknown> }> = [];
  const db = {
    rpc(nome: string, args?: Record<string, unknown>) {
      rpcCalls.push({ nome, args });
      // O handler faz `await supabase.rpc(...)`: precisa ser thenable.
      return Promise.resolve({ data: null, error: opts.posseErro ?? null });
    },
    from(table: string) {
      const filters: Array<(row: Row) => boolean> = [];
      let selectCols = "";
      let patch: Row | null = null;
      const chain: Record<string, (...args: unknown[]) => unknown> = {};
      chain.select = (cols) => { selectCols = String(cols ?? ""); return chain; };
      chain.eq = (col, val) => {
        // O fake responde por TABELA, nao por linha: guardar o filtro faria o
        // `match()` de `messages` reprovar tudo (nenhuma linha tem aquelas colunas).
        if (table === "messages") filters.push((r) => r[col as string] === val);
        return chain;
      };
      chain.is = (col, val) => { filters.push((r) => (r[col as string] ?? null) === val); return chain; };
      chain.gte = (col, val) => { filters.push((r) => String(r[col as string]) >= String(val)); return chain; };
      chain.in = () => chain;
      chain.limit = () => chain;
      chain.order = () => chain;
      chain.update = (p) => { patch = p as Row; return chain; };
      chain.upsert = (row) => { inserts.push(row as Row); return Promise.resolve({ data: null, error: null }); };
      chain.single = () => (chain.maybeSingle as () => unknown)();
      const match = () => rows.filter((r) => filters.every((f) => f(r)));
      chain.then = (res, rej) => {
        // E32: a guarda de instancia usa `.maybeSingle()` para decidir se a
        // instancia existe. Sem resposta aqui o handler saia antes de gravar.
        if (!patch && table === "whatsapp_connections") {
          const id = opts.connectionId === undefined ? "conn-1" : opts.connectionId;
          return Promise.resolve({ data: id === null ? null : { id }, error: null }).then(
            res as (v: unknown) => unknown,
            rej as ((e: unknown) => unknown) | undefined,
          );
        }
        if (patch && table === "messages") {
          for (const row of match()) {
            Object.assign(row, patch);
            updates.push({ id: row.id, patch });
          }
        }
        return Promise.resolve({ data: null, error: null }).then(
          res as (v: unknown) => unknown,
          rej as ((e: unknown) => unknown) | undefined,
        );
      };
      // Leitura por `.maybeSingle()`/`.single()`: e o que o handler usa para
      // resolver conexao e contato. Os filtros do fake nao comparam colunas do
      // banco, entao a resposta e fixa por tabela.
      chain.maybeSingle = () => {
        if (table === "whatsapp_connections") {
          const id = opts.connectionId === undefined ? "conn-1" : opts.connectionId;
          return { data: id === null ? null : { id }, error: null };
        }
        if (table === "contacts") {
          if (selectCols.includes("created_by")) return { data: { created_by: null }, error: null };
          return { data: { id: "contact-1", assigned_to: opts.assignedTo ?? null }, error: null };
        }
        if (table !== "messages") return { data: null, error: null };
        return { data: match()[0] ?? null, error: null };
      };
      return chain;
    },
  };
  return { db: db as unknown as EvolutionDbClient, updates, inserts, rpcCalls };
}

const agora = Date.now();
const iso = (msAtras: number) => new Date(agora - msAtras).toISOString();
const KEY = { id: "EXT-APARELHO", remoteJid: "5511999999999@s.whatsapp.net", fromMe: true };
const payload = { key: KEY, message: { conversation: "oi, ja respondo" }, messageTimestamp: Math.floor(agora / 1000) };
const base = { contact_id: "contact-1", sender: "agent", message_type: "text", external_id: null };

let seq = 0;
const instance = () => `inst-ia108c-${++seq}`;

Deno.test("IA-108c: mensagem nova do aparelho grava posse do atendente por 30 min", async () => {
  const nome = instance();
  const { db, rpcCalls, inserts } = makeDb([], { assignedTo: "profile-9" });
  await handleOutgoingWhatsAppMessage(db, nome, payload, KEY);
  assertEquals(inserts.length, 1, "a mensagem é gravada");
  assertEquals(rpcCalls.length, 1, "a posse é registrada uma vez");
  assertEquals(rpcCalls[0].nome, "hold_conversation_from_device", "RPC de posse do aparelho");
  assertEquals(
    rpcCalls[0].args,
    { p_contact_id: "contact-1", p_connection_id: "conn-1", p_owner_user_id: "profile-9", p_minutes: 30 },
    "contrato da RPC",
  );
});

Deno.test("IA-108c: conversa sem atendente atribuído grava posse com dono nulo", async () => {
  const nome = instance();
  const { db, rpcCalls } = makeDb([]);
  await handleOutgoingWhatsAppMessage(db, nome, payload, KEY);
  assertEquals(rpcCalls[0].args?.p_owner_user_id, null, "dono desconhecido não inventa perfil");
  assertEquals(rpcCalls[0].args?.p_minutes, 30, "mesmo prazo da tela");
});

Deno.test("IA-108c: eco de envio NOSSO (linha 'sending') não grava posse", async () => {
  const rows: Row[] = [{ ...base, id: "nova", created_at: iso(5_000), status: "sending", manually_resolved_at: null }];
  const { db, rpcCalls, updates } = makeDb(rows);
  await handleOutgoingWhatsAppMessage(db, instance(), payload, KEY);
  assertEquals(updates.map((u) => u.id), ["nova"], "a linha pendente recebe o external_id");
  assertEquals(rpcCalls, [], "o robô não pausa a si mesmo ao responder");
});

Deno.test("IA-108c: duplicata não grava posse de novo", async () => {
  const rows: Row[] = [{
    ...base, id: "ja", whatsapp_connection_id: "conn-1", external_id: "EXT-APARELHO",
    created_at: iso(60_000), status: "sent",
  }];
  const { db, rpcCalls, inserts } = makeDb(rows);
  await handleOutgoingWhatsAppMessage(db, instance(), payload, KEY);
  assertEquals(inserts, [], "sem linha nova");
  assertEquals(rpcCalls, [], "sem posse para evento repetido");
});

Deno.test("IA-108c: falha da RPC de posse não derruba o webhook", async () => {
  const nome = instance();
  const { db, rpcCalls, inserts } = makeDb([], { posseErro: { code: "42883", message: "function does not exist" } });
  await handleOutgoingWhatsAppMessage(db, nome, payload, KEY);
  assertEquals(inserts.length, 1, "a mensagem continua gravada");
  assertEquals(rpcCalls.length, 1, "a tentativa foi feita");
});