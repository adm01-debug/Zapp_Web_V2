import { assertEquals, assert } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  authorizeIntegrationRequest,
  authorizeLegacyIntegrationBearer,
  isChannelAllowed,
  isIntegrationGatewayEnabled,
  readBearer,
  readIntegrationKey,
  resolveIntegrationClient,
  sameSecret,
  type IntegrationAuthDeps,
  type IntegrationClientContext,
} from "../integration-auth.ts";

// Autenticação server-to-server do gateway de mensagens (PR da porta única).
// A edge `integration-messages` confia o envio ao resultado destas funções:
// erro de banco, credencial errada ou kill switch desligado têm de negar,
// nunca passar. Rate limit é injetado no teste para não depender do KV.

const LINHA = {
  client_id: "cli-1",
  slug: "lalamove",
  agent_user_id: "usr-1",
  agent_profile_id: "prf-1",
  allowed_channels: ["whatsapp"],
  rate_limit_per_minute: 60,
  default_whatsapp_connection_id: null,
};

function depsDe(
  resultado: { data: unknown; error: { message?: string } | null },
  extra: Partial<IntegrationAuthDeps> = {},
): IntegrationAuthDeps & { chamadas: string[] } {
  const chamadas: string[] = [];
  return {
    chamadas,
    pepper: "pepper-de-teste",
    service: {
      rpc: (name: string) => {
        chamadas.push(name);
        return Promise.resolve(resultado);
      },
    },
    rateLimit: () => Promise.resolve(true),
    ...extra,
  };
}

function req(headers: Record<string, string>): Request {
  return new Request("https://exemplo.invalid/integration-messages", {
    method: "POST",
    headers,
  });
}

const CLIENTE: IntegrationClientContext = {
  clientId: "cli-1",
  slug: "lalamove",
  agentUserId: "usr-1",
  agentProfileId: "prf-1",
  allowedChannels: ["whatsapp"],
  rateLimitPerMinute: 60,
  defaultWhatsappConnectionId: null,
};

Deno.test("sameSecret - comparação em tempo constante e tamanho diferente nega", () => {
  assert(sameSecret("abc", "abc"));
  assert(sameSecret("", ""));
  assert(!sameSecret("abc", "abd"));
  assert(!sameSecret("abc", "abcd"));
  assert(!sameSecret("", "a"));
});

Deno.test("isIntegrationGatewayEnabled - só 'true' liga o gateway", () => {
  assert(isIntegrationGatewayEnabled("true"));
  assert(isIntegrationGatewayEnabled(" TRUE "));
  for (const v of [undefined, null, "", "1", "yes", "false", "on"]) {
    assert(!isIntegrationGatewayEnabled(v), `${String(v)} não deve ligar o gateway`);
  }
});

Deno.test("readBearer / readIntegrationKey - extraem só o formato esperado", () => {
  assertEquals(readBearer(req({ Authorization: "Bearer abc" })), "abc");
  assertEquals(readBearer(req({ authorization: "bearer  abc " })), "abc");
  assertEquals(readBearer(req({ Authorization: "Basic abc" })), null);
  assertEquals(readBearer(req({})), null);

  assertEquals(readIntegrationKey(req({ "x-zapp-key": "zk_live_1" })), "zk_live_1");
  // Bearer `zk_` também vale como chave por cliente.
  assertEquals(readIntegrationKey(req({ Authorization: "Bearer zk_live_2" })), "zk_live_2");
  // Chave sem prefixo `zk_` não é chave de cliente.
  assertEquals(readIntegrationKey(req({ "x-zapp-key": "outra" })), null);
  assertEquals(readIntegrationKey(req({ "x-zapp-key": "zk_" + "a".repeat(200) })), null);
  assertEquals(readIntegrationKey(req({})), null);
});

Deno.test("authorizeIntegrationRequest - kill switch nega antes de hashear", async () => {
  const deps = depsDe({ data: LINHA, error: null }, { enabled: false });
  const r = await authorizeIntegrationRequest(req({ "x-zapp-key": "zk_live_1" }), deps);
  assertEquals(r.ok, false);
  assertEquals(r.ok === false && r.error.code, "disabled");
  assertEquals(deps.chamadas.length, 0);
});

Deno.test("authorizeIntegrationRequest - sem chave nega sem tocar no banco", async () => {
  const deps = depsDe({ data: LINHA, error: null });
  const r = await authorizeIntegrationRequest(req({}), deps);
  assertEquals(r.ok === false && r.error.code, "unauthorized");
  assertEquals(deps.chamadas.length, 0);
});

Deno.test("authorizeIntegrationRequest - hash conferido no banco e contexto montado", async () => {
  const deps = depsDe({ data: [LINHA], error: null }, {
    hashKey: (plain, pepper) => Promise.resolve(`${pepper}:${plain}`),
  });
  const r = await authorizeIntegrationRequest(req({ "x-zapp-key": "zk_live_1" }), deps);
  assertEquals(deps.chamadas, ["integration_authorize_key"]);
  assert(r.ok);
  assertEquals(r.ok && r.client, CLIENTE);
});

Deno.test("authorizeIntegrationRequest - erro de banco falha FECHADO", async () => {
  const deps = depsDe({ data: null, error: { message: "relation does not exist" } });
  const r = await authorizeIntegrationRequest(req({ "x-zapp-key": "zk_live_1" }), deps);
  assertEquals(r.ok, false);
  assertEquals(r.ok === false && r.error.code, "internal_error");
});

Deno.test("authorizeIntegrationRequest - linha vazia nega", async () => {
  for (const data of [null, [], null as unknown]) {
    const deps = depsDe({ data, error: null });
    const r = await authorizeIntegrationRequest(req({ "x-zapp-key": "zk_live_1" }), deps);
    assertEquals(r.ok === false && r.error.code, "unauthorized");
  }
});

Deno.test("authorizeIntegrationRequest - rate limit estourado devolve rate_limited", async () => {
  const deps = depsDe({ data: LINHA, error: null }, { rateLimit: () => Promise.resolve(false) });
  const r = await authorizeIntegrationRequest(req({ "x-zapp-key": "zk_live_1" }), deps);
  assertEquals(r.ok === false && r.error.code, "rate_limited");
});

Deno.test("authorizeLegacyIntegrationBearer - segredo antigo só vale se idêntico", async () => {
  const ok = depsDe({ data: LINHA, error: null }, { legacyKey: "segredo-antigo" });
  const r1 = await authorizeLegacyIntegrationBearer(req({ Authorization: "Bearer segredo-antigo" }), ok);
  assert(r1.ok);
  assertEquals(ok.chamadas, ["integration_client_by_slug"]);

  const errado = depsDe({ data: LINHA, error: null }, { legacyKey: "segredo-antigo" });
  const r2 = await authorizeLegacyIntegrationBearer(req({ Authorization: "Bearer outro" }), errado);
  assertEquals(r2.ok === false && r2.error.code, "unauthorized");
  assertEquals(errado.chamadas.length, 0);

  // Sem segredo configurado, nada passa — fail-closed.
  const semSegredo = depsDe({ data: LINHA, error: null }, { legacyKey: null });
  const r3 = await authorizeLegacyIntegrationBearer(req({ Authorization: "Bearer qualquer" }), semSegredo);
  assertEquals(r3.ok === false && r3.error.code, "unauthorized");

  const desligado = depsDe({ data: LINHA, error: null }, { legacyKey: "segredo-antigo", enabled: false });
  const r4 = await authorizeLegacyIntegrationBearer(req({ Authorization: "Bearer segredo-antigo" }), desligado);
  assertEquals(r4.ok === false && r4.error.code, "disabled");
});

Deno.test("authorizeLegacyIntegrationBearer - slug customizado chega ao RPC", async () => {
  const vistos: Record<string, unknown>[] = [];
  const deps: IntegrationAuthDeps = {
    pepper: "p",
    legacyKey: "segredo",
    legacySlug: "  lalamove  ",
    service: {
      rpc: (_n: string, args?: Record<string, unknown>) => {
        if (args) vistos.push(args);
        return Promise.resolve({ data: LINHA, error: null });
      },
    },
    rateLimit: () => Promise.resolve(true),
  };
  const r = await authorizeLegacyIntegrationBearer(req({ Authorization: "Bearer segredo" }), deps);
  assert(r.ok);
  assertEquals(vistos, [{ p_slug: "lalamove" }]);
});

Deno.test("resolveIntegrationClient - escolhe a via pela forma da credencial", async () => {
  const deps = depsDe({ data: LINHA, error: null }, { legacyKey: "segredo-antigo" });

  const porChave = await resolveIntegrationClient(req({ Authorization: "Bearer zk_live_9" }), deps);
  assert(porChave.ok);
  assertEquals(deps.chamadas, ["integration_authorize_key"]);

  deps.chamadas.length = 0;
  const porLegado = await resolveIntegrationClient(req({ Authorization: "Bearer segredo-antigo" }), deps);
  assert(porLegado.ok);
  assertEquals(deps.chamadas, ["integration_client_by_slug"]);

  deps.chamadas.length = 0;
  const semNada = await resolveIntegrationClient(req({}), deps);
  assertEquals(semNada.ok === false && semNada.error.code, "unauthorized");
  assertEquals(deps.chamadas.length, 0);
});

Deno.test("isChannelAllowed - lista vazia libera só whatsapp/auto", () => {
  const vazio: IntegrationClientContext = { ...CLIENTE, allowedChannels: [] };
  assert(isChannelAllowed(vazio, "whatsapp"));
  assert(isChannelAllowed(vazio, "auto"));
  assert(!isChannelAllowed(vazio, "email"));

  assert(isChannelAllowed(CLIENTE, "whatsapp"));
  assert(isChannelAllowed(CLIENTE, "auto"));
  assert(!isChannelAllowed(CLIENTE, "email"));
});
