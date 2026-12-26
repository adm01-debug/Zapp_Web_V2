/**
 * E021 -- falha de autenticacao do webhook precisa virar EVENTO no banco, nao
 * apenas `console.warn`.
 *
 * Defeito que estes casos provam: o 401 de instanceToken e o de HMAC so
 * logavam. A instancia ficava sem entregar mensagem e nenhuma serie, contagem
 * ou alerta acusava isso.
 *
 * Contratos verificados aqui:
 *   - 401 por token ausente/divergente grava 1 evento com motivo e instancia;
 *   - 401 por HMAC invalido grava 1 evento `hmac-invalido`;
 *   - a resposta continua 401 mesmo quando a gravacao do evento falha
 *     (best-effort: a tabela nova nao pode derrubar o webhook);
 *   - o evento NUNCA leva o token apresentado nem o corpo da requisicao.
 *
 * Banco FALSO em 127.0.0.1 (nenhuma rede fora de loopback).
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/evolution-webhook/auth-events.test.ts
 */

import { assert, assertEquals, assertFalse } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { handleEvolutionWebhook } from "./index.ts";
import { invalidateConnectionCache } from "../_shared/evolution-helpers.ts";

const INSTANCIA = "INST-E021";
const TOKEN_CERTO = "tok-certo-e021";
const TOKEN_ERRADO = "tok-errado-e021";

interface Requisicao {
  metodo: string;
  caminho: string;
  corpo: string;
}

interface FakeOpts {
  /** Quando true, a RPC do evento responde 500 (simula tabela ausente/erro). */
  falhaEvento?: boolean;
  /** HMAC esperado; quando definido, o webhook valida a assinatura. */
  segredoHmac?: string;
}

function iniciarSupabaseFalso(opts: FakeOpts = {}) {
  const requisicoes: Requisicao[] = [];
  const cabecalhos = { "content-type": "application/json" };
  const servidor = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, async (req) => {
    const url = new URL(req.url);
    const corpo = req.method === "GET" ? "" : await req.text();
    requisicoes.push({ metodo: req.method, caminho: `${url.pathname}${url.search}`, corpo });

    if (url.pathname.includes("/rest/v1/rpc/webhook_auth_event_register")) {
      if (opts.falhaEvento) {
        return new Response(
          JSON.stringify({ code: "42P01", message: "relation does not exist", details: null, hint: null }),
          { status: 500, headers: cabecalhos },
        );
      }
      return new Response(JSON.stringify("00000000-0000-0000-0000-000000000000"), { status: 200, headers: cabecalhos });
    }
    if (url.pathname.includes("/rest/v1/rpc/get_instance_token")) {
      return new Response(JSON.stringify(TOKEN_CERTO), { status: 200, headers: cabecalhos });
    }
    return new Response(req.method === "GET" ? "null" : "[]", { status: 200, headers: cabecalhos });
  });

  const porta = (servidor.addr as Deno.NetAddr).port;
  return {
    url: `http://127.0.0.1:${porta}`,
    requisicoes,
    parar: () => servidor.shutdown(),
  };
}

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const antes = new Map<string, string | undefined>();
  for (const [chave, valor] of Object.entries(vars)) {
    antes.set(chave, Deno.env.get(chave));
    if (valor === undefined) Deno.env.delete(chave);
    else Deno.env.set(chave, valor);
  }
  try {
    await fn();
  } finally {
    for (const [chave, valor] of antes) {
      if (valor === undefined) Deno.env.delete(chave);
      else Deno.env.set(chave, valor);
    }
  }
}

function eventoGravado(requisicoes: Requisicao[]): Record<string, unknown> | null {
  const pedido = requisicoes.find((r) => r.caminho.includes("/rest/v1/rpc/webhook_auth_event_register"));
  return pedido ? JSON.parse(pedido.corpo) as Record<string, unknown> : null;
}

function chamar(opcoes: { token?: string | null; instancia?: string; assinatura?: string } = {}) {
  const corpo: Record<string, unknown> = {
    event: "messages.upsert",
    instance: opcoes.instancia ?? INSTANCIA,
  };
  if (opcoes.token !== null) corpo.instanceToken = opcoes.token ?? TOKEN_ERRADO;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opcoes.assinatura !== undefined) headers["x-evolution-signature"] = opcoes.assinatura;
  return handleEvolutionWebhook(
    new Request("http://localhost/functions/v1/evolution-webhook", {
      method: "POST",
      headers,
      body: JSON.stringify(corpo),
    }),
  );
}

function envBase(falso: { url: string }) {
  return {
    SUPABASE_URL: falso.url,
    SUPABASE_SERVICE_ROLE_KEY: "fake-service-local",
    EVOLUTION_INSTANCE_TOKEN: "tok-global-e021",
    EVOLUTION_WEBHOOK_SECRET: undefined,
    WEBHOOK_SECRET: undefined,
    EVOLUTION_WEBHOOK_ENFORCE: undefined,
  };
}

Deno.test("E021: token divergente responde 401 e grava um evento com instancia e motivo", async () => {
  const falso = iniciarSupabaseFalso();
  try {
    await withEnv(envBase(falso), async () => {
      invalidateConnectionCache();
      const res = await chamar();
      assertEquals(res.status, 401);

      const evento = eventoGravado(falso.requisicoes);
      assert(evento !== null, "a rejeicao precisa deixar um evento no banco");
      assertEquals(evento.p_motivo, "token-divergente");
      assertEquals(evento.p_instance_name, INSTANCIA);
      assertEquals(evento.p_shape, "v2");
      // Nenhum token desce para o evento.
      assertFalse(JSON.stringify(evento).includes(TOKEN_ERRADO));
      assertFalse(JSON.stringify(evento).includes(TOKEN_CERTO));
    });
  } finally {
    await falso.parar();
  }
});

Deno.test("E021: token ausente responde 401 e grava o evento `token-ausente`", async () => {
  const falso = iniciarSupabaseFalso();
  try {
    await withEnv(envBase(falso), async () => {
      invalidateConnectionCache();
      const res = await chamar({ token: null });
      assertEquals(res.status, 401);
      const evento = eventoGravado(falso.requisicoes);
      assert(evento !== null);
      assertEquals(evento.p_motivo, "token-ausente");
    });
  } finally {
    await falso.parar();
  }
});

Deno.test("E021: HMAC invalido responde 401 e grava o evento `hmac-invalido`", async () => {
  const falso = iniciarSupabaseFalso();
  try {
    await withEnv(
      { ...envBase(falso), EVOLUTION_WEBHOOK_SECRET: "segredo-e021" },
      async () => {
        invalidateConnectionCache();
        const res = await chamar({ token: TOKEN_CERTO, assinatura: "assinatura-forjada" });
        assertEquals(res.status, 401);
        const evento = eventoGravado(falso.requisicoes);
        assert(evento !== null, "a rejeicao de HMAC precisa deixar evento");
        assertEquals(evento.p_motivo, "hmac-invalido");
        // Sem nome de instancia confiavel: o corpo ainda nao foi lido.
        assertEquals(evento.p_instance_name, null);
        assertFalse(JSON.stringify(evento).includes("assinatura-forjada"));
      },
    );
  } finally {
    await falso.parar();
  }
});

Deno.test("E021: falha ao gravar o evento nao muda a resposta 401 (best-effort)", async () => {
  const falso = iniciarSupabaseFalso({ falhaEvento: true });
  try {
    await withEnv(envBase(falso), async () => {
      invalidateConnectionCache();
      const res = await chamar();
      assertEquals(res.status, 401, "tabela indisponivel nao pode virar 500 nem liberar o pedido");
      assertEquals((await res.json()).error, "Unauthorized");
      assert(eventoGravado(falso.requisicoes) !== null, "a tentativa de registro precisa ter acontecido");
    });
  } finally {
    await falso.parar();
  }
});

Deno.test("E021: credencial correta nao grava evento de falha", async () => {
  const falso = iniciarSupabaseFalso();
  try {
    await withEnv(envBase(falso), async () => {
      invalidateConnectionCache();
      const res = await chamar({ token: TOKEN_CERTO });
      // O ingest sintetico devolve [] e o handler segue o fluxo normal (nao e 401).
      assert(res.status !== 401, `credencial valida nao pode dar 401 (veio ${res.status})`);
      assertEquals(eventoGravado(falso.requisicoes), null);
    });
  } finally {
    await falso.parar();
  }
});
