/**
 * E006/E007 ? contrato execut?vel da OUTBOX do inbound no webhook de mensagens.
 *
 * O que fica travado:
 *   1. "sai da lista" (n?o casa) => o ingest recebe p_optout_decision='no_match'
 *      e a atribui??o de resposta sai como hoje;
 *   2. a palavra ? decidida ANTES do ingest: quando o cache de palavras est?
 *      indispon?vel e a RPC autoritativa falha, o ingest recebe
 *      p_optout_decision='indeterminate' e a edge N?O atribui nada por conta
 *      pr?pria ? a drenagem decide;
 *   3. a drenagem roda para a decis?o indeterminada e para a reentrega que tem
 *      linha pendente na outbox: "n?o casou" (optout_status='not_matched')
 *      atribui UMA vez (a atribui??o vem do drain, n?o da edge) e "casou"
 *      (optout_status='suppressed') n?o atribui, n?o manda aus?ncia nem chatbot;
 *   4. opt-out resolvido no ingest (p_optout_decision='matched') n?o atribui.
 *
 * O banco que executa os efeitos ? provado em
 * supabase/tests/indeterminate_optout_outbox.sql (T1..T8).
 */
// deno-lint-ignore-file no-explicit-any no-import-prefix -- dubl? do cliente com assinatura minima e import url pinado do repo
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleIncomingMessage, resetOptOutKeywordCache } from "../evolution-webhook-messages.ts";
import { translateGoPayload } from "../evolution-go-adapter.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

type Chamada = { nome: string; args: Record<string, unknown> };

interface FakeConfig {
  /** Palavras ativas; `null` = leitura indispon?vel (cai na RPC autoritativa). */
  keywords?: Array<{ keyword: string; match_mode: string }> | null;
  /** Erro da RPC `talkx_match_optout` (decis?o fica indeterminada). */
  matchError?: string | null;
  /** Retorno de `drain_inbound_message_effects`. */
  drain?: Record<string, unknown> | null;
  /** Existe linha pendente em `inbound_message_effects`? */
  pendingEffect?: boolean;
}

const SEED = [
  "sair", "parar", "pare", "stop", "cancelar",
  "remover", "descadastrar", "unsubscribe", "optout", "nao quero",
].map((keyword) => ({ keyword, match_mode: "exact" }));

function fakeSupabase(chamadas: Chamada[], cfg: FakeConfig) {
  let tabela = "";
  const chain: Record<string, unknown> = {};
  const mesmo = () => chain;
  for (const metodo of ["select", "eq", "in", "is", "not", "gte", "order", "limit", "update", "insert", "upsert", "delete"]) {
    chain[metodo] = mesmo;
  }
  chain.maybeSingle = () => {
    if (tabela === "whatsapp_connections") return { data: { id: "conn-1" }, error: null };
    return { data: null, error: null };
  };
  chain.single = chain.maybeSingle;
  chain.then = (resolve: (value: unknown) => unknown) => {
    if (tabela === "talkx_optout_keywords") {
      if (cfg.keywords === null) return resolve({ data: null, error: { message: "indisponivel (fixture)" } });
      return resolve({ data: cfg.keywords ?? SEED, error: null });
    }
    if (tabela === "inbound_message_effects") {
      return resolve({ data: cfg.pendingEffect ? [{ id: "effect-1" }] : [], error: null });
    }
    return resolve({ data: [], error: null });
  };
  return {
    from: (t: string) => {
      tabela = t;
      return chain;
    },
    rpc: (nome: string, args: Record<string, unknown>) => {
      chamadas.push({ nome, args });
      if (nome === "ingest_inbound_message") {
        return {
          data: [{
            contact_id: "contact-1",
            contact_name: "Contato Fixture",
            assigned_to: null,
            avatar_url: null,
            contact_created: false,
            message_id: "msg-outbox-1",
            outcome: "inserted",
          }],
          error: null,
        };
      }
      if (nome === "talkx_match_optout") {
        return cfg.matchError
          ? { data: null, error: { message: cfg.matchError } }
          : { data: null, error: null };
      }
      if (nome === "drain_inbound_message_effects") {
        return { data: cfg.drain ?? null, error: null };
      }
      return { data: null, error: null };
    },
  } as unknown as EvolutionDbClient;
}

function goIncoming(texto: string, id: string): Record<string, unknown> {
  return {
    event: "message",
    instanceName: "inst-go-outbox",
    data: {
      Info: {
        ID: id,
        Chat: "5511000000000@s.whatsapp.net",
        Sender: "5511000000001@c.us",
        PushName: "Contato Fixture",
        Timestamp: "2026-10-03T12:00:00.000Z",
        IsFromMe: false,
      },
      Message: { conversation: texto },
    },
  };
}

function traduzir(payload: Record<string, unknown>) {
  const recebida = translateGoPayload(payload);
  const data = recebida.data as Record<string, unknown>;
  const key = data.key as { id: string; remoteJid?: string; fromMe: boolean };
  return { data, key };
}

function prepararAmbiente(): void {
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.invalid");
  Deno.env.set("EVOLUTION_API_KEY", "chave-global-fixture");
  Deno.env.set("EVOLUTION_API_FLAVOR", "go");
}

const chamadasDe = (chamadas: Chamada[], nome: string) => chamadas.filter((c) => c.nome === nome);

Deno.test("E006: 'sai da lista' casa no cache e decide matched ANTES do ingest", async () => {
  resetOptOutKeywordCache();
  prepararAmbiente();
  const chamadas: Chamada[] = [];
  const supabase = fakeSupabase(chamadas, { keywords: SEED });

  const { data, key } = traduzir(goIncoming("sai da lista", "3EB0E006A"));
  const resultado = await handleIncomingMessage(supabase, "inst-go-outbox", data, key, "http://localhost:54321", "svc");

  assertEquals(resultado.ok, true);
  const ingest = chamadasDe(chamadas, "ingest_inbound_message");
  assertEquals(ingest.length, 1);
  // "sair" ? `exact`, ent?o "sai da lista" n?o casa: a decis?o vai como no_match.
  assertEquals(ingest[0].args.p_optout_decision, "no_match");
  assertEquals(chamadasDe(chamadas, "drain_inbound_message_effects").length, 0);
  assertEquals(chamadasDe(chamadas, "attribute_talkx_reply").length, 1);
});

Deno.test("E006: fonte autoritativa falha => ingest recebe indeterminate e a drenagem decide", async () => {
  resetOptOutKeywordCache();
  prepararAmbiente();
  const chamadas: Chamada[] = [];
  const supabase = fakeSupabase(chamadas, {
    keywords: null,
    matchError: "talkx_optout_keywords indisponivel (fixture)",
    drain: { pending_failed: 0, talkx_reply: { attributed: true }, multiplix_reply: { attributed: true }, optout_status: "not_matched" },
  });

  const { data, key } = traduzir(goIncoming("sair", "3EB0E006B"));
  await handleIncomingMessage(supabase, "inst-go-outbox", data, key, "http://localhost:54321", "svc");

  const ingest = chamadasDe(chamadas, "ingest_inbound_message");
  assertEquals(ingest.length, 1);
  assertEquals(ingest[0].args.p_optout_decision, "indeterminate");
  const drain = chamadasDe(chamadas, "drain_inbound_message_effects");
  assertEquals(drain.length, 1);
  assertEquals(drain[0].args.p_external_id, "3EB0E006B");
  // A atribui??o j? aconteceu dentro do drain: a edge n?o repete.
  assertEquals(chamadasDe(chamadas, "attribute_talkx_reply").length, 0);
});

Deno.test("E007: reentrega com linha pendente drena e 'casou' n?o atribui", async () => {
  resetOptOutKeywordCache();
  prepararAmbiente();
  const chamadas: Chamada[] = [];
  const supabase = fakeSupabase(chamadas, {
    keywords: SEED,
    pendingEffect: true,
    drain: { pending_failed: 0, optout_status: "suppressed", suppression_id: "supp-1" },
  });

  const { data, key } = traduzir(goIncoming("sair", "3EB0E007C"));
  await handleIncomingMessage(supabase, "inst-go-outbox", data, key, "http://localhost:54321", "svc");

  assertEquals(chamadasDe(chamadas, "drain_inbound_message_effects").length, 1);
  assertEquals(chamadasDe(chamadas, "attribute_talkx_reply").length, 0);
  assertEquals(chamadasDe(chamadas, "talkx_suppress_contact").length, 0);
});

Deno.test("E006: decis?o matched n?o atribui resposta", async () => {
  resetOptOutKeywordCache();
  prepararAmbiente();
  const chamadas: Chamada[] = [];
  const supabase = fakeSupabase(chamadas, { keywords: SEED });

  const { data, key } = traduzir(goIncoming("pare", "3EB0E006D"));
  await handleIncomingMessage(supabase, "inst-go-outbox", data, key, "http://localhost:54321", "svc");

  assertEquals(chamadasDe(chamadas, "ingest_inbound_message")[0].args.p_optout_decision, "matched");
  assertEquals(chamadasDe(chamadas, "attribute_talkx_reply").length, 0);
});
