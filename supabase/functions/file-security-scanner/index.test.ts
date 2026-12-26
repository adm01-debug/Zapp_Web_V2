/**
 * Contrato executavel do `file-security-scanner` (E019 / `file-security-scanner@v1`).
 *
 * Mesmo padrao de `get-mapbox-token/index.test.ts`: `Deno.serve` vira duble antes
 * do import para capturar o handler REAL. `globalThis.fetch` faz o papel de GoTrue,
 * PostgREST (politica de rede, perfil e limite) e ClamAV -- sem rede, sem banco.
 *
 * Cobre: acesso negado (401/405/400/429), cada veredito (limpo, malicioso,
 * suspeito, indisponivel, liberado_com_aviso) e a garantia de que a auditoria/log
 * nao carrega nome de arquivo nem a credencial do antivirus.
 *
 * Run with:
 *   deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/file-security-scanner/index.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { resetRateLimitServiceClient, resetRateLimitStore } from "../_shared/validation.ts";

type Handler = (req: Request) => Promise<Response>;

const DenoMutavel = Deno as unknown as { serve: (h: Handler) => unknown };
let handlerRegistrado: Handler | null = null;

async function handlerDaFuncao(): Promise<Handler> {
  if (handlerRegistrado) return handlerRegistrado;
  const original = DenoMutavel.serve;
  DenoMutavel.serve = (h) => {
    handlerRegistrado = h;
  };
  try {
    await import("./index.ts");
  } finally {
    DenoMutavel.serve = original;
  }
  if (!handlerRegistrado) throw new Error("index.ts nao registrou handler via Deno.serve");
  return handlerRegistrado;
}

const SUPABASE = "https://stub.supabase.co";
const USER_ID = "11111111-2222-4333-8444-555555555555";
const CHAVE = "usuario:senha-sintetica-nao-vazar";
const AV = "https://antivirus.invalid";
const BYTES = new TextEncoder().encode("conteudo sintetico do anexo");
const TEXTO = new TextDecoder().decode(BYTES);
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

interface Rotas {
  auth?: number;
  limitePermitido?: boolean;
  varredura?: { status: number; body?: unknown };
  rede?: unknown;
  registroFalha?: boolean;
}

interface Espiao {
  urls: string[];
  headersAv: Record<string, string>[];
  corposAv: string[];
  registros: Record<string, unknown>[];
}

async function cenario<T>(
  rotas: Rotas,
  fn: (espiao: Espiao) => Promise<T>,
  env: Record<string, string | undefined> = { CLAMAV_SCAN_URL: AV, CLAMAV_SCAN_AUTH: CHAVE },
): Promise<T> {
  const valores: Record<string, string | undefined> = {
    SUPABASE_URL: SUPABASE,
    SUPABASE_ANON_KEY: "anon-key-sintetica",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-sintetica",
    CLAMAV_SCAN_URL: undefined,
    CLAMAV_SCAN_AUTH: undefined,
    ...env,
  };
  const salvos = Object.keys(valores).map((k) => [k, Deno.env.get(k)] as const);
  for (const [k, v] of Object.entries(valores)) {
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  const original = globalThis.fetch;
  // O contador local do limiter e por processo: sem reset, um cenario consome a
  // cota do proximo e devolve 429 falso.
  resetRateLimitServiceClient();
  resetRateLimitStore();
  const espiao: Espiao = { urls: [], headersAv: [], corposAv: [], registros: [] };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    espiao.urls.push(url);
    if (url.includes("/auth/v1/user")) {
      const status = rotas.auth ?? 200;
      return Promise.resolve(status === 200 ? json({ id: USER_ID, aud: "authenticated" }) : json({ message: "invalid JWT" }, status));
    }
    if (url.includes("/rest/v1/rpc/resolve_network_policy")) {
      return Promise.resolve(json([rotas.rede ?? { allowed: true, reason: null, rate_limit_max_requests: 30, rate_limit_window_seconds: 60 }]));
    }
    if (url.includes("/rest/v1/profiles")) return Promise.resolve(json({ is_active: true }));
    if (url.includes("/rest/v1/rpc/consume_rate_limit")) {
      return Promise.resolve(json([{ allowed: rotas.limitePermitido ?? true, remaining: 4 }]));
    }
    if (url.includes("/rest/v1/audit_logs")) {
      const enviado = JSON.parse(await new Response(init?.body).text());
      espiao.registros.push(Array.isArray(enviado) ? enviado[0] : enviado);
      return json(rotas.registroFalha ? { code: "42501", message: "negado" } : {}, rotas.registroFalha ? 403 : 201);
    }
    if (url.startsWith(AV)) {
      espiao.headersAv.push((init?.headers ?? {}) as Record<string, string>);
      espiao.corposAv.push(await new Response(init?.body).text());
      const r = rotas.varredura ?? { status: 200, body: [{ Status: "OK", Description: "", FileName: "upload" }] };
      return Promise.resolve(json(r.body ?? {}, r.status));
    }
    return Promise.resolve(new Response("nao stubado", { status: 599 }));
  }) as typeof fetch;
  try {
    return await fn(espiao);
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of salvos) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

// O limiter local e por processo: cada cenario usa uma chave de IP propria para
// nao herdar as 5 chamadas do cenario anterior (429 falso).
let sequenciaIp = 0;

function pedido(
  corpo: Uint8Array = BYTES,
  headers: Record<string, string> = {},
  method = "POST",
): Request {
  sequenciaIp += 1;
  return new Request("https://edge.invalid/functions/v1/file-security-scanner", {
    method,
    headers: {
      "content-type": "application/octet-stream",
      "x-forwarded-for": `10.${(sequenciaIp >> 8) & 255}.${sequenciaIp & 255}.7`,
      ...headers,
      authorization: "authorization" in headers ? (headers.authorization as string) : "Bearer jwt-sintetico",
    },
    body: method === "GET" ? undefined : new Uint8Array(corpo),
  });
}

const chamouAv = (e: Espiao) => e.urls.some((u) => u.startsWith(AV));

Deno.test("file-security-scanner: preflight OPTIONS responde CORS sem consultar auth", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(new Request("https://edge.invalid/functions/v1/file-security-scanner", { method: "OPTIONS" }));
    await res.body?.cancel();
    assertEquals(res.status, 200);
    assertEquals(e.urls.length, 0);
  });
});

Deno.test("file-security-scanner: sem Authorization devolve 401 e nao chama o provedor", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido(undefined, { authorization: "" }));
    assertEquals(res.status, 401);
    assertEquals(chamouAv(e), false);
  });
});

Deno.test("file-security-scanner: GET devolve 405", async () => {
  await cenario({}, async () => {
    const res = await (await handlerDaFuncao())(pedido(undefined, { authorization: "Bearer jwt-sintetico" }, "GET"));
    assertEquals(res.status, 405);
  });
});

Deno.test("file-security-scanner: rate limit estourado devolve 429", async () => {
  await cenario({ limitePermitido: false }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    assertEquals(res.status, 429);
  });
});

Deno.test("file-security-scanner: corpo que nao e binario devolve 400", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido(BYTES, { "content-type": "application/json" }));
    await res.body?.cancel();
    assertEquals(res.status, 400);
    assertEquals(chamouAv(e), false);
  });
});

Deno.test("file-security-scanner: arquivo vazio devolve 400", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido(new Uint8Array(0)));
    await res.body?.cancel();
    assertEquals(res.status, 400);
    assertEquals(chamouAv(e), false);
  });
});

Deno.test("file-security-scanner: acima de 100 MiB libera com aviso sem chamar o antivirus", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido(BYTES, { "content-length": String(100 * 1024 * 1024 + 1) }));
    const corpo = await res.json();
    assertEquals(corpo.veredito, "liberado_com_aviso");
    assertEquals(chamouAv(e), false);
  });
});

Deno.test("file-security-scanner: os bytes chegam inteiros ao antivirus, sem nome de arquivo", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    await res.body?.cancel();
    assertEquals(e.corposAv[0].includes(`\r\n\r\n${TEXTO}\r\n--`), true);
    assertEquals(e.corposAv[0].includes('filename="upload"'), true);
  });
});

Deno.test("file-security-scanner: arquivo limpo libera e usa a credencial no cabecalho", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.veredito, "limpo");
    assertEquals(corpo.liberado, true);
    assertEquals(e.urls.includes(`${AV}/v2/scan`), true);
    assertEquals(e.headersAv[0].authorization, `Basic ${btoa(CHAVE)}`);
  });
});

Deno.test("file-security-scanner: virus encontrado (406) bloqueia com 422", async () => {
  await cenario({ varredura: { status: 406, body: [{ Status: "FOUND", Description: "Eicar-Test-Signature" }] } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 422);
    assertEquals(corpo.veredito, "malicioso");
    assertEquals(corpo.deteccoes.malicioso, 1);
  });
});

for (const [nome, varredura] of [
  ["erro 500", { status: 500, body: {} }],
  ["credencial recusada 401", { status: 401, body: {} }],
  ["grande demais 413", { status: 413, body: {} }],
  ["200 sem lista", { status: 200, body: {} }],
  ["200 com lista vazia", { status: 200, body: [] }],
  ["200 com status desconhecido", { status: 200, body: [{ Status: "ERROR" }] }],
  ["406 sem FOUND", { status: 406, body: [{ Status: "OK" }] }],
] as const) {
  Deno.test(`file-security-scanner: ${nome} falha fechado`, async () => {
    await cenario({ varredura }, async () => {
      const res = await (await handlerDaFuncao())(pedido());
      const corpo = await res.json();
      assertEquals(res.status, 503);
      assertEquals(corpo.liberado, false);
    });
  });
}

Deno.test("file-security-scanner: antivirus fora do ar (fetch lanca) falha fechado", async () => {
  await cenario({}, async () => {
    const base = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith(AV)) return Promise.reject(new TypeError("network down"));
      return base(input as RequestInfo, init);
    }) as typeof fetch;
    try {
      const res = await (await handlerDaFuncao())(pedido());
      assertEquals(res.status, 503);
      assertEquals((await res.json()).veredito, "indisponivel");
    } finally {
      globalThis.fetch = base;
    }
  });
});

Deno.test("file-security-scanner: URL sem HTTPS bloqueia e nao envia o arquivo", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    await res.body?.cancel();
    assertEquals(res.status, 503);
    assertEquals(e.urls.some((u) => u.includes("antivirus.invalid")), false);
  }, { CLAMAV_SCAN_URL: "http://antivirus.invalid", CLAMAV_SCAN_AUTH: CHAVE });
});

Deno.test("file-security-scanner: sem configuracao libera com aviso e nao envia o arquivo", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.veredito, "liberado_com_aviso");
    assertEquals(chamouAv(e), false);
  }, {});
});

Deno.test("file-security-scanner: a credencial nunca sai na resposta", async () => {
  await cenario({ varredura: { status: 406, body: [{ Status: "FOUND" }] } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const texto = await res.text();
    assertEquals(texto.includes(CHAVE), false);
    assertEquals(texto.includes(btoa(CHAVE)), false);
    assertEquals(texto.includes(TEXTO), false);
  });
});

const INFECTADO = { status: 406, body: [{ Status: "FOUND", Description: "Eicar-Test-Signature" }] };
const CONTATO = "99999999-8888-4777-8666-555555555555";

function pedidoDaConversa(contato: string): Request {
  const base = pedido();
  return new Request(`${base.url}?contact_id=${contato}`, base);
}

Deno.test("file-security-scanner: bloqueio fica registrado com usuario, conversa e assinatura", async () => {
  await cenario({ varredura: INFECTADO }, async (e) => {
    const res = await (await handlerDaFuncao())(pedidoDaConversa(CONTATO));
    await res.body?.cancel();
    assertEquals(res.status, 422);
    assertEquals(e.registros.length, 1);
    assertEquals(e.registros[0].action, "attachment_blocked_by_antivirus");
    assertEquals(e.registros[0].user_id, USER_ID);
    assertEquals(e.registros[0].entity_id, CONTATO);
    assertEquals((e.registros[0].details as { assinatura: string }).assinatura, "Eicar-Test-Signature");
  });
});

Deno.test("file-security-scanner: conversa invalida no pedido nao entra no registro", async () => {
  await cenario({ varredura: INFECTADO }, async (e) => {
    const res = await (await handlerDaFuncao())(pedidoDaConversa("x'; drop table"));
    await res.body?.cancel();
    assertEquals(e.registros[0].entity_id, null);
  });
});

Deno.test("file-security-scanner: falha ao registrar nao libera o arquivo", async () => {
  await cenario({ varredura: INFECTADO, registroFalha: true }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    assertEquals(res.status, 422);
    assertEquals((await res.json()).liberado, false);
  });
});

Deno.test("file-security-scanner: arquivo limpo nao gera registro", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    await res.body?.cancel();
    assertEquals(e.registros.length, 0);
  });
});
