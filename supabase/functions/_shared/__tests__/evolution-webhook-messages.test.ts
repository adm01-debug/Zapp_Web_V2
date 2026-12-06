/**
 * G1 — contrato executável da AUTO-TRANSCRIÇÃO no webhook de mensagens.
 *
 * Defeito: `handleAudioTranscription` gravava `transcription: result.text`, mas a
 * Edge `ai-transcribe-audio` responde `{ transcription }`. Todo áudio recebido
 * pagava uma transcrição e gravava texto NULO como `completed` (o selo
 * "Transcrito" do player só aparece com texto, então o defeito era invisível).
 *
 * O teste chama o handler REAL com um `fetch` falso (a Edge) e um client falso e
 * trava:
 *   1. `{transcription:'oi'}` deixa a linha com o TEXTO e `completed`;
 *   2. resposta 200 SEM texto (fallback de formato) vira `failed`, NUNCA
 *      `completed` vazio;
 *   3. resposta não-ok (5xx) vira `failed`;
 *   4. `auto_transcription_enabled = 'false'` não dispara nada.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/evolution-webhook-messages.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleAudioTranscription } from "../evolution-webhook-messages.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

interface UpdateCall {
  table: string;
  values: Record<string, unknown>;
}

/**
 * Client falso: registra cada UPDATE e responde as leituras de configuração.
 * IA-124 — a trava (`update(processing)…or(…).select('id')`) devolve a linha
 * reivindicada conforme `claim`: 'ok' (1 linha), 'vazio' (0 linhas: já transcrita
 * ou em andamento) ou 'erro'. `claim` pode ser uma função para simular corrida.
 */
type ClaimResult = "ok" | "vazio" | "erro";
function fakeDb(
  updates: UpdateCall[],
  autoTranscription = "true",
  claim: ClaimResult | (() => ClaimResult) = "ok",
  orFilters: string[] = [],
  // Filtros `.eq` de cada chamada, na ordem: a guarda de estado terminal do
  // `failed` e um `.eq('transcription_status','processing')`, e sem registrar o
  // `eq` nao ha como provar que ela esta la.
  eqFilters: [string, unknown][] = [],
): EvolutionDbClient {
  const builder = (table: string) => {
    const chain: Record<string, unknown> = {};
    const same = () => chain;
    for (const metodo of ["select", "is", "in", "not", "gte", "order", "limit", "insert", "upsert", "delete"]) {
      chain[metodo] = same;
    }
    chain.eq = (coluna: string, valor: unknown) => {
      eqFilters.push([coluna, valor]);
      return chain;
    };
    chain.or = (filtro: string) => {
      orFilters.push(filtro);
      return chain;
    };
    // `.update(valores)` guarda os valores e resolve no primeiro `await` da cadeia.
    chain.update = (values: Record<string, unknown>) => {
      chain.then = (resolve: (v: unknown) => unknown) => {
        updates.push({ table, values });
        if (table === "messages" && values.transcription_status === "processing") {
          const r = typeof claim === "function" ? claim() : claim;
          if (r === "erro") return resolve({ data: null, error: { message: "trava falhou" } });
          return resolve({ data: r === "ok" ? [{ id: "msg-1" }] : [], error: null });
        }
        return resolve({ data: null, error: null });
      };
      return chain;
    };
    chain.maybeSingle = () =>
      Promise.resolve({
        data: table === "global_settings" ? { value: autoTranscription } : null,
        error: null,
      });
    chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
    return chain;
  };
  return { from: (t: string) => builder(t) } as unknown as EvolutionDbClient;
}

async function runTranscription(opts: {
  response: () => Response;
  autoTranscription?: string;
  claim?: ClaimResult;
}): Promise<{
  updates: UpdateCall[];
  messages: UpdateCall[];
  calls: string[];
  orFilters: string[];
  eqFilters: [string, unknown][];
}> {
  const updates: UpdateCall[] = [];
  const orFilters: string[] = [];
  const eqFilters: [string, unknown][] = [];
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls.push(String(input));
    return Promise.resolve(opts.response());
  }) as typeof fetch;
  try {
    await handleAudioTranscription(
      fakeDb(updates, opts.autoTranscription, opts.claim ?? "ok", orFilters, eqFilters),
      "contact-1",
      "msg-1",
      "https://local.test/storage/v1/object/public/whatsapp-media/audio.ogg",
      "https://projeto.supabase.co",
      "service-key-de-teste",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
  return {
    updates,
    messages: updates.filter((u) => u.table === "messages"),
    calls,
    orFilters,
    eqFilters,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.test(
  "G1: `{transcription:'oi'}` deixa a linha com o TEXTO e status completed",
  async () => {
    const { messages, calls } = await runTranscription({
      response: () => jsonResponse({ transcription: "oi" }),
    });

    assertEquals(calls.length, 1, "o webhook dispara a Edge de transcrição uma vez");
    assertEquals(
      messages[0].values.transcription_status,
      "processing",
      "marca processing antes de pagar o provedor",
    );
    const last = messages[messages.length - 1];
    assertEquals(last.values.transcription, "oi", "grava o TEXTO que a Edge devolveu (não result.text)");
    assertEquals(last.values.transcription_status, "completed", "conclui como completed");
    assertEquals(
      messages.some((u) => u.values.transcription_status === "completed" && !u.values.transcription),
      false,
      "nenhum caminho pode gravar completed sem texto",
    );
  },
);

Deno.test(
  "G1: resposta 200 sem texto (fallback de formato) vira failed, nunca completed vazio",
  async () => {
    const { messages } = await runTranscription({
      response: () => jsonResponse({ transcription: "", fallback: true, error: "INVALID_AUDIO" }),
    });

    const last = messages[messages.length - 1];
    assertEquals(last.values.transcription_status, "failed", "sem texto o estado é failed");
    assertEquals(
      "transcription" in last.values,
      false,
      "não escreve texto nenhum quando não há texto",
    );
    assertEquals(
      messages.some((u) => u.values.transcription_status === "completed"),
      false,
      "não pode marcar completed com texto vazio",
    );
  },
);

Deno.test("G1: resposta não-ok (5xx) marca failed", async () => {
  const { messages } = await runTranscription({
    response: () => new Response("boom", { status: 500 }),
  });

  const last = messages[messages.length - 1];
  assertEquals(last.values.transcription_status, "failed", "erro da Edge vira failed");
});

Deno.test("G1: auto_transcription_enabled='false' não dispara transcrição", async () => {
  const { calls, messages } = await runTranscription({
    response: () => jsonResponse({ transcription: "oi" }),
    autoTranscription: "false",
  });

  assertEquals(calls.length, 0, "nada é enviado à Edge quando a transcrição automática está desligada");
  assertEquals(messages.length, 0, "nenhum UPDATE em messages");
});

// IA-124 — transcrição automática sem duplicar: trava atômica antes da Edge.

Deno.test("IA-124: a trava inclui 'pending' (DEFAULT da coluna), NULL e 'failed'", async () => {
  const { orFilters, calls } = await runTranscription({
    response: () => jsonResponse({ transcription: "oi" }),
  });

  assertEquals(calls.length, 1, "áudio novo (pending) continua sendo transcrito");
  assertEquals(orFilters, ["transcription_status.is.null,transcription_status.in.(pending,failed)"]);
});

Deno.test("IA-124: mensagem já transcrita ou em processing (trava devolve 0 linhas) não chama a Edge", async () => {
  const { calls, messages } = await runTranscription({
    response: () => jsonResponse({ transcription: "oi" }),
    claim: "vazio",
  });

  assertEquals(calls.length, 0, "nada é pago de novo");
  assertEquals(messages.length, 1, "só a tentativa de trava toca em messages");
  assertEquals(messages[0].values.transcription_status, "processing");
});

Deno.test("IA-124: erro na trava não chama a Edge (sem trava, sem gasto)", async () => {
  const { calls, messages } = await runTranscription({
    response: () => jsonResponse({ transcription: "oi" }),
    claim: "erro",
  });

  assertEquals(calls.length, 0);
  assertEquals(messages.length, 1, "não grava failed/completed sem ter reivindicado");
});

Deno.test("IA-124: dois eventos concorrentes do mesmo áudio pagam o provedor UMA vez", async () => {
  const updates: UpdateCall[] = [];
  const calls: string[] = [];
  let reivindicada = false;
  const claim = (): ClaimResult => {
    if (reivindicada) return "vazio";
    reivindicada = true;
    return "ok";
  };
  const db = fakeDb(updates, "true", claim);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls.push(String(input));
    return Promise.resolve(jsonResponse({ transcription: "oi" }));
  }) as typeof fetch;
  try {
    const args = [
      "contact-1",
      "msg-1",
      "https://local.test/storage/v1/object/public/whatsapp-media/audio.ogg",
      "https://projeto.supabase.co",
      "service-key-de-teste",
    ] as const;
    await Promise.all([
      handleAudioTranscription(db, ...args),
      handleAudioTranscription(db, ...args),
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  assertEquals(calls.length, 1, "só quem ganhou a trava chama a Edge");
  const concluidas = updates.filter((u) => u.values.transcription_status === "completed");
  assertEquals(concluidas.length, 1);
});

// ─── O `failed` do webhook nao pode apagar o estado terminal da Edge ─────────
// Producao 14/11 -> 02/12: 5.331 chamadas de transcricao, 100% HTTP 401 nos dois
// provedores, ~600 por dia, zero transcricoes. A Edge gravava o estado real, o
// webhook o sobrescrevia com `failed` e a trava do IA-124 (que reivindica
// `null`/`pending`/`failed`) pegava a MESMA mensagem no evento seguinte, pagando
// a chamada recusada de novo. A gravacao de falha agora so vale enquanto a linha
// estiver em `processing`.
Deno.test("falha da Edge: o `failed` do webhook e condicionado a `processing`", async () => {
  const { messages, eqFilters } = await runTranscription({
    response: () => new Response("erro do provedor", { status: 502 }),
  });

  const falha = messages.filter((m) => m.values.transcription_status === "failed");
  assertEquals(falha.length, 1, "uma gravacao de falha");

  // A guarda: depois do UPDATE de falha, a cadeia filtra por id E por
  // `transcription_status = 'processing'`. Antes so havia o filtro de id.
  const guarda = eqFilters.filter(
    ([coluna, valor]) => coluna === "transcription_status" && valor === "processing",
  );
  assertEquals(
    guarda.length,
    1,
    "sem este .eq o webhook sobrescreve o estado terminal da Edge e o laco volta",
  );
});

Deno.test("resposta vazia da Edge tambem respeita o estado terminal", async () => {
  const { messages, eqFilters } = await runTranscription({
    // 200 sem `transcription`: falha de formato, nao de credencial.
    response: () => jsonResponse({}),
  });

  assertEquals(
    messages.filter((m) => m.values.transcription_status === "failed").length,
    1,
    "resposta vazia continua `failed` (vale repetir)",
  );
  assertEquals(
    eqFilters.filter(([c, v]) => c === "transcription_status" && v === "processing").length,
    1,
    "a mesma guarda vale no caminho da resposta vazia",
  );
});

Deno.test("sucesso NAO leva a guarda: o texto tem de ser gravado de qualquer forma", async () => {
  const { messages, eqFilters } = await runTranscription({
    response: () => jsonResponse({ transcription: "bom dia" }),
  });

  const ok = messages.filter((m) => m.values.transcription_status === "completed");
  assertEquals(ok.length, 1, "o sucesso grava `completed`");
  assertEquals(ok[0].values.transcription, "bom dia", "com o texto");
  assertEquals(
    eqFilters.filter(([c, v]) => c === "transcription_status" && v === "processing").length,
    0,
    "a guarda e so do caminho de falha; no sucesso ela atrasaria a transcricao paga",
  );
});
