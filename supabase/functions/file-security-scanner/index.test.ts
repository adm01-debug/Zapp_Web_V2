/**
 * Contrato executavel do `file-security-scanner` (E019 / `file-security-scanner@v1`).
 *
 * Mesmo padrao de `get-mapbox-token/index.test.ts`: `Deno.serve` vira duble antes
 * do import para capturar o handler REAL. `globalThis.fetch` faz o papel de GoTrue,
<<<<<<< HEAD
 * PostgREST (politica de rede, perfil e limite) e VirusTotal -- sem rede, sem banco.
 *
 * Cobre: acesso negado (401/405/400/429), cada veredito (limpo, malicioso,
 * suspeito, indisponivel, liberado_com_aviso) e a garantia de que a auditoria/log
 * nao carrega nome de arquivo nem a chave do provedor.
=======
 * PostgREST (politica de rede, perfil e limite) e ClamAV -- sem rede, sem banco.
 *
 * Cobre: acesso negado (401/405/400/429), cada veredito (limpo, malicioso,
 * suspeito, indisponivel, liberado_com_aviso) e a garantia de que a auditoria/log
 * nao carrega nome de arquivo nem a credencial do antivirus.
>>>>>>> origin/main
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
<<<<<<< HEAD
const CHAVE = "vt-chave-sintetica-nao-vazar";
const CONTRATO = "file-security-scanner@v1";

const BYTES = new TextEncoder().encode("conteudo sintetico do anexo");
const B64 = btoa(String.fromCharCode(...BYTES));
const HASH = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", BYTES)))
  .map((b) => b.toString(16).padStart(2, "0"))
  .join("");

=======
const CHAVE = "usuario:senha-sintetica-nao-vazar";
const AV = "https://antivirus.invalid";
const BYTES = new TextEncoder().encode("conteudo sintetico do anexo");
const TEXTO = new TextDecoder().decode(BYTES);
>>>>>>> origin/main
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

interface Rotas {
  auth?: number;
  limitePermitido?: boolean;
<<<<<<< HEAD
  arquivo?: { status: number; body?: unknown };
  upload?: { status: number; body?: unknown };
=======
  varredura?: { status: number; body?: unknown };
>>>>>>> origin/main
  rede?: unknown;
}

interface Espiao {
  urls: string[];
<<<<<<< HEAD
  headersVt: Record<string, string>[];
=======
  headersAv: Record<string, string>[];
  corposAv: string[];
>>>>>>> origin/main
}

async function cenario<T>(
  rotas: Rotas,
  fn: (espiao: Espiao) => Promise<T>,
<<<<<<< HEAD
  env: Record<string, string | undefined> = { VIRUSTOTAL_API_KEY: CHAVE },
=======
  env: Record<string, string | undefined> = { CLAMAV_SCAN_URL: AV, CLAMAV_SCAN_AUTH: CHAVE },
>>>>>>> origin/main
): Promise<T> {
  const valores: Record<string, string | undefined> = {
    SUPABASE_URL: SUPABASE,
    SUPABASE_ANON_KEY: "anon-key-sintetica",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-sintetica",
<<<<<<< HEAD
    VIRUSTOTAL_API_KEY: undefined,
=======
    CLAMAV_SCAN_URL: undefined,
    CLAMAV_SCAN_AUTH: undefined,
>>>>>>> origin/main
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
<<<<<<< HEAD
  const espiao: Espiao = { urls: [], headersVt: [] };
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
=======
  const espiao: Espiao = { urls: [], headersAv: [], corposAv: [] };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
>>>>>>> origin/main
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
<<<<<<< HEAD
    if (url.includes("virustotal.com")) {
      espiao.headersVt.push((init?.headers ?? {}) as Record<string, string>);
      if (init?.method === "POST") {
        const u = rotas.upload ?? { status: 200, body: { data: { id: "analise-123", type: "analysis" } } };
        return Promise.resolve(json(u.body ?? {}, u.status));
      }
      const a = rotas.arquivo ?? { status: 404, body: { error: { code: "NotFoundError" } } };
      return Promise.resolve(json(a.body ?? {}, a.status));
=======
    if (url.startsWith(AV)) {
      espiao.headersAv.push((init?.headers ?? {}) as Record<string, string>);
      espiao.corposAv.push(await new Response(init?.body).text());
      const r = rotas.varredura ?? { status: 200, body: [{ Status: "OK", Description: "", FileName: "upload" }] };
      return Promise.resolve(json(r.body ?? {}, r.status));
>>>>>>> origin/main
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
<<<<<<< HEAD
  corpo: unknown = { contract: CONTRATO, data_base64: B64 },
=======
  corpo: Uint8Array = BYTES,
>>>>>>> origin/main
  headers: Record<string, string> = {},
  method = "POST",
): Request {
  sequenciaIp += 1;
  return new Request("https://edge.invalid/functions/v1/file-security-scanner", {
    method,
    headers: {
<<<<<<< HEAD
      "content-type": "application/json",
=======
      "content-type": "application/octet-stream",
>>>>>>> origin/main
      "x-forwarded-for": `10.${(sequenciaIp >> 8) & 255}.${sequenciaIp & 255}.7`,
      ...headers,
      authorization: "authorization" in headers ? (headers.authorization as string) : "Bearer jwt-sintetico",
    },
<<<<<<< HEAD
    body: method === "GET" ? undefined : JSON.stringify(corpo),
  });
}

const stats = (malicious: number, suspicious: number, undetected = 60) => ({
  data: { attributes: { last_analysis_stats: { malicious, suspicious, undetected, harmless: 0, timeout: 0, failure: 0 }, last_analysis_id: "analise-previa" } },
});
=======
    body: method === "GET" ? undefined : new Uint8Array(corpo),
  });
}

const chamouAv = (e: Espiao) => e.urls.some((u) => u.startsWith(AV));
>>>>>>> origin/main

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
<<<<<<< HEAD
    assertEquals(e.urls.some((u) => u.includes("virustotal")), false);
=======
    assertEquals(chamouAv(e), false);
>>>>>>> origin/main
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

<<<<<<< HEAD
Deno.test("file-security-scanner: corpo fora do contrato devolve 400", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido({ contract: "outro@v1", data_base64: B64 }));
    assertEquals(res.status, 400);
    assertEquals(e.urls.some((u) => u.includes("virustotal")), false);
  });
});

Deno.test("file-security-scanner: hash desconhecido sobe para analise e falha fechado", async () => {
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 503);
    assertEquals(corpo.veredito, "indisponivel");
    assertEquals(corpo.liberado, false);
    assertEquals(corpo.analise_id, "analise-123");
    assertEquals(e.urls.some((u) => u.endsWith(`files/${HASH}`)), true, "consulta por hash do conteudo");
    // A chave vai no header e nao aparece em nenhuma URL chamada.
    assertEquals(e.urls.every((u) => !u.includes(CHAVE)), true);
  });
});

Deno.test("file-security-scanner: arquivo conhecido e limpo libera", async () => {
  await cenario({ arquivo: { status: 200, body: stats(0, 0) } }, async (e) => {
=======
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
>>>>>>> origin/main
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.veredito, "limpo");
    assertEquals(corpo.liberado, true);
<<<<<<< HEAD
    assertEquals(corpo.motivo, null);
    assertEquals(e.urls.some((u) => u.includes("virustotal.com/api/v3/files") && !u.includes("analysis")), true);
  });
});

Deno.test("file-security-scanner: deteccao maliciosa bloqueia com 422", async () => {
  await cenario({ arquivo: { status: 200, body: stats(3, 0) } }, async () => {
=======
    assertEquals(e.urls.includes(`${AV}/v2/scan`), true);
    assertEquals(e.headersAv[0].authorization, `Basic ${btoa(CHAVE)}`);
  });
});

Deno.test("file-security-scanner: virus encontrado (406) bloqueia com 422", async () => {
  await cenario({ varredura: { status: 406, body: [{ Status: "FOUND", Description: "Eicar-Test-Signature" }] } }, async () => {
>>>>>>> origin/main
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 422);
    assertEquals(corpo.veredito, "malicioso");
<<<<<<< HEAD
    assertEquals(corpo.liberado, false);
    assertEquals(corpo.deteccoes.malicioso, 3);
  });
});

Deno.test("file-security-scanner: deteccao suspeita bloqueia com 422", async () => {
  await cenario({ arquivo: { status: 200, body: stats(0, 2) } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 422);
    assertEquals(corpo.veredito, "suspeito");
    assertEquals(corpo.deteccoes.suspeito_total, 2);
  });
});

Deno.test("file-security-scanner: laudo sem motor concluido falha fechado", async () => {
  await cenario({ arquivo: { status: 200, body: { data: { attributes: { last_analysis_stats: {} } } } } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    assertEquals((await res.json()).veredito, "indisponivel");
  });
});

Deno.test("file-security-scanner: provedor em 500 falha fechado (nao libera)", async () => {
  await cenario({ arquivo: { status: 500, body: {} } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 503);
    assertEquals(corpo.liberado, false);
  });
});

Deno.test("file-security-scanner: provedor fora do ar (fetch lanca) falha fechado", async () => {
  const original = globalThis.fetch;
=======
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
>>>>>>> origin/main
  await cenario({}, async () => {
    const base = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
<<<<<<< HEAD
      if (url.includes("virustotal.com")) return Promise.reject(new TypeError("network down"));
=======
      if (url.startsWith(AV)) return Promise.reject(new TypeError("network down"));
>>>>>>> origin/main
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
<<<<<<< HEAD
  globalThis.fetch = original;
});

Deno.test("file-security-scanner: chave recusada libera com aviso", async () => {
  await cenario({ arquivo: { status: 403, body: { error: { code: "ForbiddenError" } } } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.veredito, "liberado_com_aviso");
    assertEquals(corpo.liberado, true);
    assertEquals(typeof corpo.motivo, "string");
  });
});

Deno.test("file-security-scanner: sem segredo libera com aviso e nao chama o provedor", async () => {
=======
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
>>>>>>> origin/main
  await cenario({}, async (e) => {
    const res = await (await handlerDaFuncao())(pedido());
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.veredito, "liberado_com_aviso");
<<<<<<< HEAD
    assertEquals(e.urls.some((u) => u.includes("virustotal")), false);
  }, { VIRUSTOTAL_API_KEY: undefined });
});

Deno.test("file-security-scanner: a chave do provedor nunca sai na resposta", async () => {
  await cenario({ arquivo: { status: 200, body: stats(1, 0) } }, async () => {
    const res = await (await handlerDaFuncao())(pedido());
    const texto = await res.text();
    assertEquals(texto.includes(CHAVE), false);
    assertEquals(texto.includes(B64), false);
    assertEquals(texto.includes(HASH), false);
=======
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
>>>>>>> origin/main
  });
});
