import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AI_PROVIDER_SECRET_ALLOWLIST, AI_PROVIDER_SECRET_HOSTS, assertAiProviderEndpoint, validateAiProviderEndpoint, validateAiProviderEndpointResolved, validateAiProviderSecretBinding, validateAiProviderSecretName, validatedAiFetch } from "../ai-provider-egress.ts";
const PROVIDER_ENDPOINTS = [
  "https://api.deepseek.com/v1/chat/completions",
  "https://api.z.ai/api/coding/paas/v4/chat/completions",
  "https://openrouter.ai/api/v1/chat/completions"
];
/** Resolver de teste: nunca toca a rede (o CI roda com --allow-net=127.0.0.1). */ const publicResolver = async (_hostname)=>[
    "93.184.216.34"
  ];
const resolverFor = (addresses)=>async ()=>addresses;
Deno.test("IA-EGRESS-001: endpoint de provedor exige https público sem credencial/porta", ()=>{
  for (const endpoint of PROVIDER_ENDPOINTS){
    assertEquals(validateAiProviderEndpoint(endpoint).ok, true, endpoint);
  }
  for (const endpoint of [
    "http://api.deepseek.com/v1/chat/completions",
    "https://user:pass@api.openai.com/v1",
    "https://api.openai.com:8080/v1",
    "https://localhost/v1",
    "https://api.internal/v1",
    "https://api.local/v1",
    "https://api",
    "not a url",
    ""
  ]){
    const result = validateAiProviderEndpoint(endpoint);
    assertEquals(result.ok, false, endpoint);
  }
});
Deno.test("IA-EGRESS-001: endpoint de provedor bloqueia IP privado/literal/loopback/metadata", ()=>{
  for (const endpoint of [
    "https://127.0.0.1/v1",
    "https://169.254.169.254/latest/meta-data/",
    "https://10.0.0.1/v1",
    "https://192.168.0.1/v1",
    "https://172.16.0.1/v1",
    "https://[::1]/v1",
    "https://[fc00::1]/v1",
    "https://93.184.216.34/v1"
  ]){
    const result = validateAiProviderEndpoint(endpoint);
    assertEquals(result.ok, false, endpoint);
  }
});
Deno.test("IA-EGRESS-001: secret fora da ALLOWLIST de provedor é recusado", ()=>{
  // Allowlist é POSITIVA: o que não é credencial de provedor conhecida não passa —
  // inclusive secrets de infraestrutura que ninguém enumerou numa lista negativa.
  for (const name of [
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_ANON_KEY",
    "EVOLUTION_API_KEY",
    "EVOLUTION_INSTANCE_TOKEN",
    "CRON_SECRET",
    "PREVIEW_EGRESS_SHARED_SECRET",
    "TALKX_ENGINE_JWT",
    "RESEND_API_KEY",
    "PROMOGIFTS_SUPABASE_SERVICE_ROLE_KEY",
    // não enumerados em lista negativa nenhuma — a blocklist antiga deixava passar:
    "GITHUB_TOKEN",
    "TYPES_SYNC_PR_TOKEN",
    "EXTERNAL_SUPABASE_SERVICE_ROLE_KEY",
    "ZAPP_DARKBLUE_PREMIUM_TOKEN",
    "CHAVE_INVENTADA"
  ]){
    const result = validateAiProviderSecretName(name);
    assertEquals(result.ok, false, name);
  }
  for (const name of AI_PROVIDER_SECRET_ALLOWLIST){
    assertEquals(validateAiProviderSecretName(name).ok, true, name);
  }
  for (const name of [
    "DEEPSEEK_API_KEY",
    "GLM_API_KEY",
    "OPENROUTER_API_KEY",
    "LOVABLE_API_KEY"
  ]){
    assertEquals(validateAiProviderSecretName(name).ok, true, name);
  }
  // Ausente/vazio/inválido
  for (const name of [
    "",
    "   ",
    "deepseek_api_key",
    "CHAVE COM ESPAÇO",
    "1CHAVE"
  ]){
    assertEquals(validateAiProviderSecretName(name).ok, false, name);
  }
  assertEquals(validateAiProviderSecretName(null).ok, false);
  assertEquals(validateAiProviderSecretName(undefined).ok, false);
});
Deno.test("IA-EGRESS-001: hostname que RESOLVE para IP privado é bloqueado antes do fetch", async ()=>{
  // O texto da URL (`127.0.0.1.nip.io`) é um hostname público válido — só a
  // resolução DNS revela que ele aponta para loopback.
  assertEquals(validateAiProviderEndpoint("https://127.0.0.1.nip.io/v1").ok, true);
  for (const addresses of [
    [
      "127.0.0.1"
    ],
    [
      "169.254.169.254"
    ],
    [
      "10.0.0.1"
    ],
    [
      "172.16.0.1"
    ],
    [
      "192.168.0.1"
    ],
    [
      "::1"
    ],
    [
      "fd00::1"
    ],
    [
      "93.184.216.34",
      "127.0.0.1"
    ]
  ]){
    let called = false;
    const fetcher = async ()=>{
      called = true;
      return new Response("{}", {
        status: 200
      });
    };
    let threw = false;
    try {
      await validatedAiFetch("https://127.0.0.1.nip.io/v1", {
        method: "POST"
      }, {
        fetcher,
        resolver: resolverFor(addresses)
      });
    } catch  {
      threw = true;
    }
    assert(threw, `deveria lançar para resolução ${addresses.join(",")}`);
    assertEquals(called, false, `fetcher não pode ser chamado (${addresses.join(",")})`);
  }
  // O mesmo host com resolução pública passa e devolve os endereços validados.
  const resolution = await validateAiProviderEndpointResolved("https://api.deepseek.com/v1/chat/completions", resolverFor([
    "93.184.216.34"
  ]));
  assertEquals(resolution.ok, true);
});
Deno.test("IA-EGRESS-001: falha ou resposta vazia de DNS bloqueia (fail-closed)", async ()=>{
  for (const resolver of [
    async ()=>[],
    async ()=>{
      throw new Error("NXDOMAIN");
    }
  ]){
    let called = false;
    const fetcher = async ()=>{
      called = true;
      return new Response("{}", {
        status: 200
      });
    };
    let threw = false;
    try {
      await validatedAiFetch("https://api.deepseek.com/v1", {
        method: "POST"
      }, {
        fetcher,
        resolver
      });
    } catch  {
      threw = true;
    }
    assert(threw, "resolução vazia/erro deve lançar");
    assertEquals(called, false, "fetcher não pode ser chamado quando o DNS não valida");
  }
});
Deno.test("IA-EGRESS-001: DNS rebinding — host que troca de endereço é bloqueado", async ()=>{
  // Alterna público → privado entre as duas consultas feitas antes do envio.
  let queries = 0;
  const flippingResolver = async ()=>{
    queries += 1;
    return queries === 1 ? [
      "93.184.216.34"
    ] : [
      "127.0.0.1"
    ];
  };
  let called = false;
  const fetcher = async ()=>{
    called = true;
    return new Response("{}", {
      status: 200
    });
  };
  let threw = false;
  try {
    await validatedAiFetch("https://rebind.example.com/v1", {
      method: "POST"
    }, {
      fetcher,
      resolver: flippingResolver
    });
  } catch  {
    threw = true;
  }
  assert(threw, "resolução que muda antes do envio deve lançar");
  assertEquals(called, false, "fetcher não pode ser chamado com DNS instável");
  // Conjunto de endereços diferente (sem endereço privado) também é rebinding.
  let seen = 0;
  const rotatingResolver = async ()=>{
    seen += 1;
    return seen === 1 ? [
      "93.184.216.34"
    ] : [
      "93.184.216.35"
    ];
  };
  let threwRotating = false;
  try {
    await validatedAiFetch("https://rebind.example.com/v1", {
      method: "POST"
    }, {
      fetcher,
      resolver: rotatingResolver
    });
  } catch  {
    threwRotating = true;
  }
  assert(threwRotating, "conjunto de endereços diferente na validação deve lançar");
  // Durante a requisição (redirect mesmo host): o conjunto tem de continuar igual.
  let calls = 0;
  const duringRequestResolver = async ()=>{
    calls += 1;
    return calls <= 2 ? [
      "93.184.216.34"
    ] : [
      "10.0.0.7"
    ];
  };
  let redirectFetched = 0;
  const redirectFetcher = async (input)=>{
    redirectFetched += 1;
    if (input.endsWith("/v1")) {
      return new Response(null, {
        status: 302,
        headers: {
          location: "https://rebind.example.com/v2"
        }
      });
    }
    return new Response("{}", {
      status: 200
    });
  };
  let threwDuring = false;
  try {
    await validatedAiFetch("https://rebind.example.com/v1", {
      method: "POST"
    }, {
      fetcher: redirectFetcher,
      resolver: duringRequestResolver
    });
  } catch  {
    threwDuring = true;
  }
  assert(threwDuring, "DNS que muda no meio da requisição deve lançar");
  assertEquals(redirectFetched, 1, "o destino do redirect não pode ser chamado");
});
Deno.test("IA-EGRESS-001: validatedAiFetch segue redirect mesma origem e bloqueia privado/outra origem", async ()=>{
  // Redirect para a MESMA origem → seguido.
  const calls = [];
  const okFetcher = async (input)=>{
    calls.push(input);
    if (input.endsWith("/v2")) {
      return new Response("{}", {
        status: 200
      });
    }
    return new Response(null, {
      status: 302,
      headers: {
        location: "https://api.z.ai/v2"
      }
    });
  };
  const ok = await validatedAiFetch("https://api.z.ai/v1", {
    method: "POST"
  }, {
    fetcher: okFetcher,
    resolver: publicResolver
  });
  assertEquals(ok.status, 200);
  assertEquals(calls.length, 2, "deveria seguir um redirect mesma-origem");
  // Redirect para OUTRA origem pública → bloqueado ANTES do segundo fetch:
  // Authorization da API key nunca chega a outro host.
  const crossOriginCalls = [];
  const crossFetcher = async (input)=>{
    crossOriginCalls.push(input);
    return new Response(null, {
      status: 302,
      headers: {
        location: "https://openrouter.ai/api/v1/chat/completions"
      }
    });
  };
  let threwCross = false;
  try {
    await validatedAiFetch("https://api.z.ai/v1", {
      method: "POST",
      headers: {
        Authorization: "Bearer segredo"
      }
    }, {
      fetcher: crossFetcher,
      resolver: publicResolver
    });
  } catch  {
    threwCross = true;
  }
  assert(threwCross, "redirect para outra origem deve lançar");
  assertEquals(crossOriginCalls.length, 1, "o host de destino não pode ser chamado");
  assertEquals(crossOriginCalls[0], "https://api.z.ai/v1");
  // Redirect para IP privado → bloqueado com throw (sem segundo fetch).
  let evilCalls = 0;
  const evilFetcher = async ()=>{
    evilCalls += 1;
    return new Response(null, {
      status: 302,
      headers: {
        location: "http://169.254.169.254/latest/meta-data/"
      }
    });
  };
  let threw = false;
  try {
    await validatedAiFetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST"
    }, {
      fetcher: evilFetcher,
      resolver: publicResolver
    });
  } catch  {
    threw = true;
  }
  assert(threw, "redirect para destino privado deve lançar");
  assertEquals(evilCalls, 1, "o destino privado do redirect não pode ser chamado");
  // Redirect para host PÚBLICO que resolve para IP privado → bloqueado por DNS.
  let rebindCalls = 0;
  const rebindFetcher = async (input)=>{
    rebindCalls += 1;
    if (input.endsWith("/v1")) {
      return new Response(null, {
        status: 302,
        headers: {
          location: "https://127.0.0.1.nip.io/v2"
        }
      });
    }
    return new Response("{}", {
      status: 200
    });
  };
  const mixedResolver = async (hostname)=>hostname.endsWith("nip.io") ? [
      "127.0.0.1"
    ] : [
      "93.184.216.34"
    ];
  let threwRebind = false;
  try {
    await validatedAiFetch("https://openrouter.ai/api/v1", {
      method: "POST"
    }, {
      fetcher: rebindFetcher,
      resolver: mixedResolver
    });
  } catch  {
    threwRebind = true;
  }
  assert(threwRebind, "redirect para host que resolve para IP privado deve lançar");
  assertEquals(rebindCalls, 1, "o host do redirect não pode ser chamado");
});
Deno.test("IA-EGRESS-001: validatedAiFetch reescreve POST→GET e descarta body em 303/302", async ()=>{
  for (const status of [
    303,
    302
  ]){
    const hops = [];
    const fetcher = async (input, init)=>{
      if (input.endsWith("/v2")) {
        hops.push({
          method: init.method,
          body: init.body,
          contentType: new Headers(init.headers).get("content-type")
        });
        return new Response("{}", {
          status: 200
        });
      }
      return new Response(null, {
        status,
        headers: {
          location: "https://api.z.ai/v2"
        }
      });
    };
    const res = await validatedAiFetch("https://api.z.ai/v1", {
      method: "POST",
      headers: {
        Authorization: "Bearer k",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        a: 1
      })
    }, {
      fetcher,
      resolver: publicResolver
    });
    assertEquals(res.status, 200);
    assertEquals(hops.length, 1);
    assertEquals(hops[0].method, "GET", `status ${status} deve reescrever POST→GET`);
    assertEquals(hops[0].body, null, `status ${status} deve descartar o body`);
    assertEquals(hops[0].contentType, null, `status ${status} deve remover content-type`);
  }
  // 307 preserva método e body (redirect sem reescrita).
  const hops307 = [];
  const fetcher307 = async (input, init)=>{
    if (input.endsWith("/v2")) {
      hops307.push({
        method: init.method,
        body: init.body
      });
      return new Response("{}", {
        status: 200
      });
    }
    return new Response(null, {
      status: 307,
      headers: {
        location: "https://api.z.ai/v2"
      }
    });
  };
  const res307 = await validatedAiFetch("https://api.z.ai/v1", {
    method: "POST",
    body: "payload"
  }, {
    fetcher: fetcher307,
    resolver: publicResolver
  });
  assertEquals(res307.status, 200);
  assertEquals(hops307[0].method, "POST");
  assertEquals(hops307[0].body, "payload");
});
// A guarda de texto é o ponto de ligação dos chamadores (`ai-generate`,
// `ai-proxy`, `ai-providers`). Ela é usada sozinha — sem DNS — porque o passo
// de resolução (`validatedAiFetch`) ainda depende de prova no Edge Runtime.
Deno.test("IA-EGRESS-001: assertAiProviderEndpoint recusa metadata/loopback/http", ()=>{
  for (const endpoint of [
    "http://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1/v1",
    "http://api.deepseek.com/v1/chat/completions"
  ]){
    let threw = false;
    try {
      assertAiProviderEndpoint(endpoint);
    } catch  {
      threw = true;
    }
    assert(threw, `assertAiProviderEndpoint deveria recusar ${endpoint}`);
  }
});
Deno.test("IA-EGRESS-001: assertAiProviderEndpoint aceita os endpoints públicos em produção", ()=>{
  for (const endpoint of PROVIDER_ENDPOINTS){
    const url = assertAiProviderEndpoint(endpoint);
    assertEquals(url.hostname, new URL(endpoint).hostname);
  }
});
// ── IA-017: vínculo credencial ↔ host ──────────────────────────────────────────
Deno.test("IA-017: todo secret da allowlist tem host vinculado (e só eles)", ()=>{
  assertEquals(Object.keys(AI_PROVIDER_SECRET_HOSTS).sort(), [
    ...AI_PROVIDER_SECRET_ALLOWLIST
  ].sort());
});
Deno.test("IA-017: chave só passa no host do próprio provedor (endpoints de produção)", ()=>{
  for (const [nome, endpoint] of [
    [
      "GLM_API_KEY",
      "https://api.z.ai/api/coding/paas/v4/chat/completions"
    ],
    [
      "OPENROUTER_API_KEY",
      "https://openrouter.ai/api/v1/chat/completions"
    ],
    [
      "DEEPSEEK_API_KEY",
      "https://api.deepseek.com/v1/chat/completions"
    ],
    [
      "LOVABLE_API_KEY",
      "https://ai.gateway.lovable.dev/v1/chat/completions"
    ],
    [
      "OPENAI_API_KEY",
      "https://API.OPENAI.COM./v1/chat/completions"
    ]
  ]){
    const r = validateAiProviderSecretBinding(nome, endpoint);
    assertEquals(r.ok, true, `${nome} → ${endpoint}`);
  }
});
Deno.test("IA-017: chave para outro host, subdomínio, sufixo ou http é recusada", ()=>{
  for (const [nome, endpoint] of [
    [
      "OPENAI_API_KEY",
      "https://evil.example.com/v1/chat/completions"
    ],
    [
      "OPENAI_API_KEY",
      "https://api.openai.com.evil.com/v1"
    ],
    [
      "OPENAI_API_KEY",
      "https://x.api.openai.com/v1"
    ],
    [
      "OPENAI_API_KEY",
      "http://api.openai.com/v1"
    ],
    [
      "OPENAI_API_KEY",
      "https://api.deepseek.com/v1"
    ],
    [
      "OPENAI_API_KEY",
      "não é url"
    ],
    [
      "SUPABASE_SERVICE_ROLE_KEY",
      "https://api.openai.com/v1"
    ],
    [
      "",
      "https://api.openai.com/v1"
    ]
  ]){
    const r = validateAiProviderSecretBinding(nome, endpoint);
    assertEquals(r.ok, false, `${nome} → ${endpoint}`);
    if (!r.ok) assert(!r.reason.includes(endpoint), "o motivo não pode repetir a URL");
  }
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDI3LWFpLWVuZHBvaW50L3N1cGFiYXNlL2Z1bmN0aW9ucy9fc2hhcmVkL19fdGVzdHNfXy9haS1wcm92aWRlci1lZ3Jlc3MudGVzdC50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBhc3NlcnQsIGFzc2VydEVxdWFscyB9IGZyb20gXCJodHRwczovL2Rlbm8ubGFuZC9zdGRAMC4yMjQuMC9hc3NlcnQvbW9kLnRzXCI7XG5pbXBvcnQge1xuICBBSV9QUk9WSURFUl9TRUNSRVRfQUxMT1dMSVNULFxuICBBSV9QUk9WSURFUl9TRUNSRVRfSE9TVFMsXG4gIGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludCxcbiAgdmFsaWRhdGVBaVByb3ZpZGVyRW5kcG9pbnQsXG4gIHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQsXG4gIHZhbGlkYXRlQWlQcm92aWRlclNlY3JldEJpbmRpbmcsXG4gIHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUsXG4gIHZhbGlkYXRlZEFpRmV0Y2gsXG59IGZyb20gXCIuLi9haS1wcm92aWRlci1lZ3Jlc3MudHNcIjtcblxuY29uc3QgUFJPVklERVJfRU5EUE9JTlRTID0gW1xuICBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCIsXG4gIFwiaHR0cHM6Ly9hcGkuei5haS9hcGkvY29kaW5nL3BhYXMvdjQvY2hhdC9jb21wbGV0aW9uc1wiLFxuICBcImh0dHBzOi8vb3BlbnJvdXRlci5haS9hcGkvdjEvY2hhdC9jb21wbGV0aW9uc1wiLFxuXTtcblxuLyoqIFJlc29sdmVyIGRlIHRlc3RlOiBudW5jYSB0b2NhIGEgcmVkZSAobyBDSSByb2RhIGNvbSAtLWFsbG93LW5ldD0xMjcuMC4wLjEpLiAqL1xuY29uc3QgcHVibGljUmVzb2x2ZXIgPSBhc3luYyAoX2hvc3RuYW1lOiBzdHJpbmcpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PiBbXCI5My4xODQuMjE2LjM0XCJdO1xuY29uc3QgcmVzb2x2ZXJGb3IgPSAoYWRkcmVzc2VzOiByZWFkb25seSBzdHJpbmdbXSkgPT4gYXN5bmMgKCk6IFByb21pc2U8cmVhZG9ubHkgc3RyaW5nW10+ID0+IGFkZHJlc3NlcztcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogZW5kcG9pbnQgZGUgcHJvdmVkb3IgZXhpZ2UgaHR0cHMgcMO6YmxpY28gc2VtIGNyZWRlbmNpYWwvcG9ydGFcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IGVuZHBvaW50IG9mIFBST1ZJREVSX0VORFBPSU5UUykge1xuICAgIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCkub2ssIHRydWUsIGVuZHBvaW50KTtcbiAgfVxuXG4gIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgW1xuICAgIFwiaHR0cDovL2FwaS5kZWVwc2Vlay5jb20vdjEvY2hhdC9jb21wbGV0aW9uc1wiLCAvLyBodHRwXG4gICAgXCJodHRwczovL3VzZXI6cGFzc0BhcGkub3BlbmFpLmNvbS92MVwiLCAvLyBjcmVkZW5jaWFsIGVtYnV0aWRhXG4gICAgXCJodHRwczovL2FwaS5vcGVuYWkuY29tOjgwODAvdjFcIiwgLy8gcG9ydGEgbsOjbyBwYWRyw6NvXG4gICAgXCJodHRwczovL2xvY2FsaG9zdC92MVwiLCAvLyBob3N0bmFtZSBpbnRlcm5vXG4gICAgXCJodHRwczovL2FwaS5pbnRlcm5hbC92MVwiLCAvLyBzdWZpeG8gaW50ZXJub1xuICAgIFwiaHR0cHM6Ly9hcGkubG9jYWwvdjFcIiwgLy8gc3VmaXhvIGludGVybm9cbiAgICBcImh0dHBzOi8vYXBpXCIsIC8vIHNlbSBkb23DrW5pbyBww7pibGljb1xuICAgIFwibm90IGEgdXJsXCIsXG4gICAgXCJcIixcbiAgXSkge1xuICAgIGNvbnN0IHJlc3VsdCA9IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50KGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMocmVzdWx0Lm9rLCBmYWxzZSwgZW5kcG9pbnQpO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogZW5kcG9pbnQgZGUgcHJvdmVkb3IgYmxvcXVlaWEgSVAgcHJpdmFkby9saXRlcmFsL2xvb3BiYWNrL21ldGFkYXRhXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBlbmRwb2ludCBvZiBbXG4gICAgXCJodHRwczovLzEyNy4wLjAuMS92MVwiLFxuICAgIFwiaHR0cHM6Ly8xNjkuMjU0LjE2OS4yNTQvbGF0ZXN0L21ldGEtZGF0YS9cIixcbiAgICBcImh0dHBzOi8vMTAuMC4wLjEvdjFcIixcbiAgICBcImh0dHBzOi8vMTkyLjE2OC4wLjEvdjFcIixcbiAgICBcImh0dHBzOi8vMTcyLjE2LjAuMS92MVwiLFxuICAgIFwiaHR0cHM6Ly9bOjoxXS92MVwiLFxuICAgIFwiaHR0cHM6Ly9bZmMwMDo6MV0vdjFcIixcbiAgICBcImh0dHBzOi8vOTMuMTg0LjIxNi4zNC92MVwiLCAvLyBJUCBww7pibGljbyBsaXRlcmFsIChwcm92ZWRvciBkZXZlIHNlciBub21lIEROUylcbiAgXSkge1xuICAgIGNvbnN0IHJlc3VsdCA9IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50KGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMocmVzdWx0Lm9rLCBmYWxzZSwgZW5kcG9pbnQpO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogc2VjcmV0IGZvcmEgZGEgQUxMT1dMSVNUIGRlIHByb3ZlZG9yIMOpIHJlY3VzYWRvXCIsICgpID0+IHtcbiAgLy8gQWxsb3dsaXN0IMOpIFBPU0lUSVZBOiBvIHF1ZSBuw6NvIMOpIGNyZWRlbmNpYWwgZGUgcHJvdmVkb3IgY29uaGVjaWRhIG7Do28gcGFzc2Eg4oCUXG4gIC8vIGluY2x1c2l2ZSBzZWNyZXRzIGRlIGluZnJhZXN0cnV0dXJhIHF1ZSBuaW5ndcOpbSBlbnVtZXJvdSBudW1hIGxpc3RhIG5lZ2F0aXZhLlxuICBmb3IgKGNvbnN0IG5hbWUgb2YgW1xuICAgIFwiU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLFxuICAgIFwiU1VQQUJBU0VfQU5PTl9LRVlcIixcbiAgICBcIkVWT0xVVElPTl9BUElfS0VZXCIsXG4gICAgXCJFVk9MVVRJT05fSU5TVEFOQ0VfVE9LRU5cIixcbiAgICBcIkNST05fU0VDUkVUXCIsXG4gICAgXCJQUkVWSUVXX0VHUkVTU19TSEFSRURfU0VDUkVUXCIsXG4gICAgXCJUQUxLWF9FTkdJTkVfSldUXCIsXG4gICAgXCJSRVNFTkRfQVBJX0tFWVwiLFxuICAgIFwiUFJPTU9HSUZUU19TVVBBQkFTRV9TRVJWSUNFX1JPTEVfS0VZXCIsXG4gICAgLy8gbsOjbyBlbnVtZXJhZG9zIGVtIGxpc3RhIG5lZ2F0aXZhIG5lbmh1bWEg4oCUIGEgYmxvY2tsaXN0IGFudGlnYSBkZWl4YXZhIHBhc3NhcjpcbiAgICBcIkdJVEhVQl9UT0tFTlwiLFxuICAgIFwiVFlQRVNfU1lOQ19QUl9UT0tFTlwiLFxuICAgIFwiRVhURVJOQUxfU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLFxuICAgIFwiWkFQUF9EQVJLQkxVRV9QUkVNSVVNX1RPS0VOXCIsXG4gICAgXCJDSEFWRV9JTlZFTlRBREFcIixcbiAgXSkge1xuICAgIGNvbnN0IHJlc3VsdCA9IHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUobmFtZSk7XG4gICAgYXNzZXJ0RXF1YWxzKHJlc3VsdC5vaywgZmFsc2UsIG5hbWUpO1xuICB9XG5cbiAgZm9yIChjb25zdCBuYW1lIG9mIEFJX1BST1ZJREVSX1NFQ1JFVF9BTExPV0xJU1QpIHtcbiAgICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZShuYW1lKS5vaywgdHJ1ZSwgbmFtZSk7XG4gIH1cbiAgZm9yIChjb25zdCBuYW1lIG9mIFtcIkRFRVBTRUVLX0FQSV9LRVlcIiwgXCJHTE1fQVBJX0tFWVwiLCBcIk9QRU5ST1VURVJfQVBJX0tFWVwiLCBcIkxPVkFCTEVfQVBJX0tFWVwiXSkge1xuICAgIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXROYW1lKG5hbWUpLm9rLCB0cnVlLCBuYW1lKTtcbiAgfVxuXG4gIC8vIEF1c2VudGUvdmF6aW8vaW52w6FsaWRvXG4gIGZvciAoY29uc3QgbmFtZSBvZiBbXCJcIiwgXCIgICBcIiwgXCJkZWVwc2Vla19hcGlfa2V5XCIsIFwiQ0hBVkUgQ09NIEVTUEHDh09cIiwgXCIxQ0hBVkVcIl0pIHtcbiAgICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZShuYW1lKS5vaywgZmFsc2UsIG5hbWUpO1xuICB9XG4gIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXROYW1lKG51bGwpLm9rLCBmYWxzZSk7XG4gIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXROYW1lKHVuZGVmaW5lZCkub2ssIGZhbHNlKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS1FR1JFU1MtMDAxOiBob3N0bmFtZSBxdWUgUkVTT0xWRSBwYXJhIElQIHByaXZhZG8gw6kgYmxvcXVlYWRvIGFudGVzIGRvIGZldGNoXCIsIGFzeW5jICgpID0+IHtcbiAgLy8gTyB0ZXh0byBkYSBVUkwgKGAxMjcuMC4wLjEubmlwLmlvYCkgw6kgdW0gaG9zdG5hbWUgcMO6YmxpY28gdsOhbGlkbyDigJQgc8OzIGFcbiAgLy8gcmVzb2x1w6fDo28gRE5TIHJldmVsYSBxdWUgZWxlIGFwb250YSBwYXJhIGxvb3BiYWNrLlxuICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyRW5kcG9pbnQoXCJodHRwczovLzEyNy4wLjAuMS5uaXAuaW8vdjFcIikub2ssIHRydWUpO1xuXG4gIGZvciAoY29uc3QgYWRkcmVzc2VzIG9mIFtcbiAgICBbXCIxMjcuMC4wLjFcIl0sXG4gICAgW1wiMTY5LjI1NC4xNjkuMjU0XCJdLFxuICAgIFtcIjEwLjAuMC4xXCJdLFxuICAgIFtcIjE3Mi4xNi4wLjFcIl0sXG4gICAgW1wiMTkyLjE2OC4wLjFcIl0sXG4gICAgW1wiOjoxXCJdLFxuICAgIFtcImZkMDA6OjFcIl0sXG4gICAgW1wiOTMuMTg0LjIxNi4zNFwiLCBcIjEyNy4wLjAuMVwiXSwgLy8gbWlzdHVyYSBww7pibGljbyArIHByaXZhZG9cbiAgXSkge1xuICAgIGxldCBjYWxsZWQgPSBmYWxzZTtcbiAgICBjb25zdCBmZXRjaGVyID0gYXN5bmMgKCk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICAgIGNhbGxlZCA9IHRydWU7XG4gICAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgICB9O1xuICAgIGxldCB0aHJldyA9IGZhbHNlO1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly8xMjcuMC4wLjEubmlwLmlvL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgICAgIGZldGNoZXIsXG4gICAgICAgIHJlc29sdmVyOiByZXNvbHZlckZvcihhZGRyZXNzZXMpLFxuICAgICAgfSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICB0aHJldyA9IHRydWU7XG4gICAgfVxuICAgIGFzc2VydCh0aHJldywgYGRldmVyaWEgbGFuw6dhciBwYXJhIHJlc29sdcOnw6NvICR7YWRkcmVzc2VzLmpvaW4oXCIsXCIpfWApO1xuICAgIGFzc2VydEVxdWFscyhjYWxsZWQsIGZhbHNlLCBgZmV0Y2hlciBuw6NvIHBvZGUgc2VyIGNoYW1hZG8gKCR7YWRkcmVzc2VzLmpvaW4oXCIsXCIpfSlgKTtcbiAgfVxuXG4gIC8vIE8gbWVzbW8gaG9zdCBjb20gcmVzb2x1w6fDo28gcMO6YmxpY2EgcGFzc2EgZSBkZXZvbHZlIG9zIGVuZGVyZcOnb3MgdmFsaWRhZG9zLlxuICBjb25zdCByZXNvbHV0aW9uID0gYXdhaXQgdmFsaWRhdGVBaVByb3ZpZGVyRW5kcG9pbnRSZXNvbHZlZChcbiAgICBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCIsXG4gICAgcmVzb2x2ZXJGb3IoW1wiOTMuMTg0LjIxNi4zNFwiXSksXG4gICk7XG4gIGFzc2VydEVxdWFscyhyZXNvbHV0aW9uLm9rLCB0cnVlKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS1FR1JFU1MtMDAxOiBmYWxoYSBvdSByZXNwb3N0YSB2YXppYSBkZSBETlMgYmxvcXVlaWEgKGZhaWwtY2xvc2VkKVwiLCBhc3luYyAoKSA9PiB7XG4gIGZvciAoY29uc3QgcmVzb2x2ZXIgb2YgW1xuICAgIGFzeW5jICgpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PiBbXSxcbiAgICBhc3luYyAoKTogUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT4gPT4ge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiTlhET01BSU5cIik7XG4gICAgfSxcbiAgXSkge1xuICAgIGxldCBjYWxsZWQgPSBmYWxzZTtcbiAgICBjb25zdCBmZXRjaGVyID0gYXN5bmMgKCk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICAgIGNhbGxlZCA9IHRydWU7XG4gICAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgICB9O1xuICAgIGxldCB0aHJldyA9IGZhbHNlO1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7IGZldGNoZXIsIHJlc29sdmVyIH0pO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhyZXcgPSB0cnVlO1xuICAgIH1cbiAgICBhc3NlcnQodGhyZXcsIFwicmVzb2x1w6fDo28gdmF6aWEvZXJybyBkZXZlIGxhbsOnYXJcIik7XG4gICAgYXNzZXJ0RXF1YWxzKGNhbGxlZCwgZmFsc2UsIFwiZmV0Y2hlciBuw6NvIHBvZGUgc2VyIGNoYW1hZG8gcXVhbmRvIG8gRE5TIG7Do28gdmFsaWRhXCIpO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogRE5TIHJlYmluZGluZyDigJQgaG9zdCBxdWUgdHJvY2EgZGUgZW5kZXJlw6dvIMOpIGJsb3F1ZWFkb1wiLCBhc3luYyAoKSA9PiB7XG4gIC8vIEFsdGVybmEgcMO6YmxpY28g4oaSIHByaXZhZG8gZW50cmUgYXMgZHVhcyBjb25zdWx0YXMgZmVpdGFzIGFudGVzIGRvIGVudmlvLlxuICBsZXQgcXVlcmllcyA9IDA7XG4gIGNvbnN0IGZsaXBwaW5nUmVzb2x2ZXIgPSBhc3luYyAoKTogUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT4gPT4ge1xuICAgIHF1ZXJpZXMgKz0gMTtcbiAgICByZXR1cm4gcXVlcmllcyA9PT0gMSA/IFtcIjkzLjE4NC4yMTYuMzRcIl0gOiBbXCIxMjcuMC4wLjFcIl07XG4gIH07XG4gIGxldCBjYWxsZWQgPSBmYWxzZTtcbiAgY29uc3QgZmV0Y2hlciA9IGFzeW5jICgpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgY2FsbGVkID0gdHJ1ZTtcbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgfTtcbiAgbGV0IHRocmV3ID0gZmFsc2U7XG4gIHRyeSB7XG4gICAgYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vcmViaW5kLmV4YW1wbGUuY29tL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgICBmZXRjaGVyLFxuICAgICAgcmVzb2x2ZXI6IGZsaXBwaW5nUmVzb2x2ZXIsXG4gICAgfSk7XG4gIH0gY2F0Y2gge1xuICAgIHRocmV3ID0gdHJ1ZTtcbiAgfVxuICBhc3NlcnQodGhyZXcsIFwicmVzb2x1w6fDo28gcXVlIG11ZGEgYW50ZXMgZG8gZW52aW8gZGV2ZSBsYW7Dp2FyXCIpO1xuICBhc3NlcnRFcXVhbHMoY2FsbGVkLCBmYWxzZSwgXCJmZXRjaGVyIG7Do28gcG9kZSBzZXIgY2hhbWFkbyBjb20gRE5TIGluc3TDoXZlbFwiKTtcblxuICAvLyBDb25qdW50byBkZSBlbmRlcmXDp29zIGRpZmVyZW50ZSAoc2VtIGVuZGVyZcOnbyBwcml2YWRvKSB0YW1iw6ltIMOpIHJlYmluZGluZy5cbiAgbGV0IHNlZW4gPSAwO1xuICBjb25zdCByb3RhdGluZ1Jlc29sdmVyID0gYXN5bmMgKCk6IFByb21pc2U8cmVhZG9ubHkgc3RyaW5nW10+ID0+IHtcbiAgICBzZWVuICs9IDE7XG4gICAgcmV0dXJuIHNlZW4gPT09IDEgPyBbXCI5My4xODQuMjE2LjM0XCJdIDogW1wiOTMuMTg0LjIxNi4zNVwiXTtcbiAgfTtcbiAgbGV0IHRocmV3Um90YXRpbmcgPSBmYWxzZTtcbiAgdHJ5IHtcbiAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9yZWJpbmQuZXhhbXBsZS5jb20vdjFcIiwgeyBtZXRob2Q6IFwiUE9TVFwiIH0sIHtcbiAgICAgIGZldGNoZXIsXG4gICAgICByZXNvbHZlcjogcm90YXRpbmdSZXNvbHZlcixcbiAgICB9KTtcbiAgfSBjYXRjaCB7XG4gICAgdGhyZXdSb3RhdGluZyA9IHRydWU7XG4gIH1cbiAgYXNzZXJ0KHRocmV3Um90YXRpbmcsIFwiY29uanVudG8gZGUgZW5kZXJlw6dvcyBkaWZlcmVudGUgbmEgdmFsaWRhw6fDo28gZGV2ZSBsYW7Dp2FyXCIpO1xuXG4gIC8vIER1cmFudGUgYSByZXF1aXNpw6fDo28gKHJlZGlyZWN0IG1lc21vIGhvc3QpOiBvIGNvbmp1bnRvIHRlbSBkZSBjb250aW51YXIgaWd1YWwuXG4gIGxldCBjYWxscyA9IDA7XG4gIGNvbnN0IGR1cmluZ1JlcXVlc3RSZXNvbHZlciA9IGFzeW5jICgpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PiB7XG4gICAgY2FsbHMgKz0gMTtcbiAgICByZXR1cm4gY2FsbHMgPD0gMiA/IFtcIjkzLjE4NC4yMTYuMzRcIl0gOiBbXCIxMC4wLjAuN1wiXTtcbiAgfTtcbiAgbGV0IHJlZGlyZWN0RmV0Y2hlZCA9IDA7XG4gIGNvbnN0IHJlZGlyZWN0RmV0Y2hlciA9IGFzeW5jIChpbnB1dDogc3RyaW5nKTogUHJvbWlzZTxSZXNwb25zZT4gPT4ge1xuICAgIHJlZGlyZWN0RmV0Y2hlZCArPSAxO1xuICAgIGlmIChpbnB1dC5lbmRzV2l0aChcIi92MVwiKSkge1xuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1czogMzAyLCBoZWFkZXJzOiB7IGxvY2F0aW9uOiBcImh0dHBzOi8vcmViaW5kLmV4YW1wbGUuY29tL3YyXCIgfSB9KTtcbiAgICB9XG4gICAgcmV0dXJuIG5ldyBSZXNwb25zZShcInt9XCIsIHsgc3RhdHVzOiAyMDAgfSk7XG4gIH07XG4gIGxldCB0aHJld0R1cmluZyA9IGZhbHNlO1xuICB0cnkge1xuICAgIGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL3JlYmluZC5leGFtcGxlLmNvbS92MVwiLCB7IG1ldGhvZDogXCJQT1NUXCIgfSwge1xuICAgICAgZmV0Y2hlcjogcmVkaXJlY3RGZXRjaGVyLFxuICAgICAgcmVzb2x2ZXI6IGR1cmluZ1JlcXVlc3RSZXNvbHZlcixcbiAgICB9KTtcbiAgfSBjYXRjaCB7XG4gICAgdGhyZXdEdXJpbmcgPSB0cnVlO1xuICB9XG4gIGFzc2VydCh0aHJld0R1cmluZywgXCJETlMgcXVlIG11ZGEgbm8gbWVpbyBkYSByZXF1aXNpw6fDo28gZGV2ZSBsYW7Dp2FyXCIpO1xuICBhc3NlcnRFcXVhbHMocmVkaXJlY3RGZXRjaGVkLCAxLCBcIm8gZGVzdGlubyBkbyByZWRpcmVjdCBuw6NvIHBvZGUgc2VyIGNoYW1hZG9cIik7XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogdmFsaWRhdGVkQWlGZXRjaCBzZWd1ZSByZWRpcmVjdCBtZXNtYSBvcmlnZW0gZSBibG9xdWVpYSBwcml2YWRvL291dHJhIG9yaWdlbVwiLCBhc3luYyAoKSA9PiB7XG4gIC8vIFJlZGlyZWN0IHBhcmEgYSBNRVNNQSBvcmlnZW0g4oaSIHNlZ3VpZG8uXG4gIGNvbnN0IGNhbGxzOiBzdHJpbmdbXSA9IFtdO1xuICBjb25zdCBva0ZldGNoZXIgPSBhc3luYyAoaW5wdXQ6IHN0cmluZyk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICBjYWxscy5wdXNoKGlucHV0KTtcbiAgICBpZiAoaW5wdXQuZW5kc1dpdGgoXCIvdjJcIikpIHtcbiAgICAgIHJldHVybiBuZXcgUmVzcG9uc2UoXCJ7fVwiLCB7IHN0YXR1czogMjAwIH0pO1xuICAgIH1cbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKG51bGwsIHsgc3RhdHVzOiAzMDIsIGhlYWRlcnM6IHsgbG9jYXRpb246IFwiaHR0cHM6Ly9hcGkuei5haS92MlwiIH0gfSk7XG4gIH07XG4gIGNvbnN0IG9rID0gYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vYXBpLnouYWkvdjFcIiwgeyBtZXRob2Q6IFwiUE9TVFwiIH0sIHtcbiAgICBmZXRjaGVyOiBva0ZldGNoZXIsXG4gICAgcmVzb2x2ZXI6IHB1YmxpY1Jlc29sdmVyLFxuICB9KTtcbiAgYXNzZXJ0RXF1YWxzKG9rLnN0YXR1cywgMjAwKTtcbiAgYXNzZXJ0RXF1YWxzKGNhbGxzLmxlbmd0aCwgMiwgXCJkZXZlcmlhIHNlZ3VpciB1bSByZWRpcmVjdCBtZXNtYS1vcmlnZW1cIik7XG5cbiAgLy8gUmVkaXJlY3QgcGFyYSBPVVRSQSBvcmlnZW0gcMO6YmxpY2Eg4oaSIGJsb3F1ZWFkbyBBTlRFUyBkbyBzZWd1bmRvIGZldGNoOlxuICAvLyBBdXRob3JpemF0aW9uIGRhIEFQSSBrZXkgbnVuY2EgY2hlZ2EgYSBvdXRybyBob3N0LlxuICBjb25zdCBjcm9zc09yaWdpbkNhbGxzOiBzdHJpbmdbXSA9IFtdO1xuICBjb25zdCBjcm9zc0ZldGNoZXIgPSBhc3luYyAoaW5wdXQ6IHN0cmluZyk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICBjcm9zc09yaWdpbkNhbGxzLnB1c2goaW5wdXQpO1xuICAgIHJldHVybiBuZXcgUmVzcG9uc2UobnVsbCwgeyBzdGF0dXM6IDMwMiwgaGVhZGVyczogeyBsb2NhdGlvbjogXCJodHRwczovL29wZW5yb3V0ZXIuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnNcIiB9IH0pO1xuICB9O1xuICBsZXQgdGhyZXdDcm9zcyA9IGZhbHNlO1xuICB0cnkge1xuICAgIGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXG4gICAgICBcImh0dHBzOi8vYXBpLnouYWkvdjFcIixcbiAgICAgIHsgbWV0aG9kOiBcIlBPU1RcIiwgaGVhZGVyczogeyBBdXRob3JpemF0aW9uOiBcIkJlYXJlciBzZWdyZWRvXCIgfSB9LFxuICAgICAgeyBmZXRjaGVyOiBjcm9zc0ZldGNoZXIsIHJlc29sdmVyOiBwdWJsaWNSZXNvbHZlciB9LFxuICAgICk7XG4gIH0gY2F0Y2gge1xuICAgIHRocmV3Q3Jvc3MgPSB0cnVlO1xuICB9XG4gIGFzc2VydCh0aHJld0Nyb3NzLCBcInJlZGlyZWN0IHBhcmEgb3V0cmEgb3JpZ2VtIGRldmUgbGFuw6dhclwiKTtcbiAgYXNzZXJ0RXF1YWxzKGNyb3NzT3JpZ2luQ2FsbHMubGVuZ3RoLCAxLCBcIm8gaG9zdCBkZSBkZXN0aW5vIG7Do28gcG9kZSBzZXIgY2hhbWFkb1wiKTtcbiAgYXNzZXJ0RXF1YWxzKGNyb3NzT3JpZ2luQ2FsbHNbMF0sIFwiaHR0cHM6Ly9hcGkuei5haS92MVwiKTtcblxuICAvLyBSZWRpcmVjdCBwYXJhIElQIHByaXZhZG8g4oaSIGJsb3F1ZWFkbyBjb20gdGhyb3cgKHNlbSBzZWd1bmRvIGZldGNoKS5cbiAgbGV0IGV2aWxDYWxscyA9IDA7XG4gIGNvbnN0IGV2aWxGZXRjaGVyID0gYXN5bmMgKCk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICBldmlsQ2FsbHMgKz0gMTtcbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKG51bGwsIHsgc3RhdHVzOiAzMDIsIGhlYWRlcnM6IHsgbG9jYXRpb246IFwiaHR0cDovLzE2OS4yNTQuMTY5LjI1NC9sYXRlc3QvbWV0YS1kYXRhL1wiIH0gfSk7XG4gIH07XG4gIGxldCB0aHJldyA9IGZhbHNlO1xuICB0cnkge1xuICAgIGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL29wZW5yb3V0ZXIuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnNcIiwgeyBtZXRob2Q6IFwiUE9TVFwiIH0sIHtcbiAgICAgIGZldGNoZXI6IGV2aWxGZXRjaGVyLFxuICAgICAgcmVzb2x2ZXI6IHB1YmxpY1Jlc29sdmVyLFxuICAgIH0pO1xuICB9IGNhdGNoIHtcbiAgICB0aHJldyA9IHRydWU7XG4gIH1cbiAgYXNzZXJ0KHRocmV3LCBcInJlZGlyZWN0IHBhcmEgZGVzdGlubyBwcml2YWRvIGRldmUgbGFuw6dhclwiKTtcbiAgYXNzZXJ0RXF1YWxzKGV2aWxDYWxscywgMSwgXCJvIGRlc3Rpbm8gcHJpdmFkbyBkbyByZWRpcmVjdCBuw6NvIHBvZGUgc2VyIGNoYW1hZG9cIik7XG5cbiAgLy8gUmVkaXJlY3QgcGFyYSBob3N0IFDDmkJMSUNPIHF1ZSByZXNvbHZlIHBhcmEgSVAgcHJpdmFkbyDihpIgYmxvcXVlYWRvIHBvciBETlMuXG4gIGxldCByZWJpbmRDYWxscyA9IDA7XG4gIGNvbnN0IHJlYmluZEZldGNoZXIgPSBhc3luYyAoaW5wdXQ6IHN0cmluZyk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICByZWJpbmRDYWxscyArPSAxO1xuICAgIGlmIChpbnB1dC5lbmRzV2l0aChcIi92MVwiKSkge1xuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1czogMzAyLCBoZWFkZXJzOiB7IGxvY2F0aW9uOiBcImh0dHBzOi8vMTI3LjAuMC4xLm5pcC5pby92MlwiIH0gfSk7XG4gICAgfVxuICAgIHJldHVybiBuZXcgUmVzcG9uc2UoXCJ7fVwiLCB7IHN0YXR1czogMjAwIH0pO1xuICB9O1xuICBjb25zdCBtaXhlZFJlc29sdmVyID0gYXN5bmMgKGhvc3RuYW1lOiBzdHJpbmcpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PlxuICAgIGhvc3RuYW1lLmVuZHNXaXRoKFwibmlwLmlvXCIpID8gW1wiMTI3LjAuMC4xXCJdIDogW1wiOTMuMTg0LjIxNi4zNFwiXTtcbiAgbGV0IHRocmV3UmViaW5kID0gZmFsc2U7XG4gIHRyeSB7XG4gICAgYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vb3BlbnJvdXRlci5haS9hcGkvdjFcIiwgeyBtZXRob2Q6IFwiUE9TVFwiIH0sIHtcbiAgICAgIGZldGNoZXI6IHJlYmluZEZldGNoZXIsXG4gICAgICByZXNvbHZlcjogbWl4ZWRSZXNvbHZlcixcbiAgICB9KTtcbiAgfSBjYXRjaCB7XG4gICAgdGhyZXdSZWJpbmQgPSB0cnVlO1xuICB9XG4gIGFzc2VydCh0aHJld1JlYmluZCwgXCJyZWRpcmVjdCBwYXJhIGhvc3QgcXVlIHJlc29sdmUgcGFyYSBJUCBwcml2YWRvIGRldmUgbGFuw6dhclwiKTtcbiAgYXNzZXJ0RXF1YWxzKHJlYmluZENhbGxzLCAxLCBcIm8gaG9zdCBkbyByZWRpcmVjdCBuw6NvIHBvZGUgc2VyIGNoYW1hZG9cIik7XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogdmFsaWRhdGVkQWlGZXRjaCByZWVzY3JldmUgUE9TVOKGkkdFVCBlIGRlc2NhcnRhIGJvZHkgZW0gMzAzLzMwMlwiLCBhc3luYyAoKSA9PiB7XG4gIGZvciAoY29uc3Qgc3RhdHVzIG9mIFszMDMsIDMwMl0pIHtcbiAgICBjb25zdCBob3BzOiBBcnJheTx7IG1ldGhvZD86IHN0cmluZzsgYm9keT86IHVua25vd247IGNvbnRlbnRUeXBlOiBzdHJpbmcgfCBudWxsIH0+ID0gW107XG4gICAgY29uc3QgZmV0Y2hlciA9IGFzeW5jIChpbnB1dDogc3RyaW5nLCBpbml0OiBSZXF1ZXN0SW5pdCk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICAgIGlmIChpbnB1dC5lbmRzV2l0aChcIi92MlwiKSkge1xuICAgICAgICBob3BzLnB1c2goe1xuICAgICAgICAgIG1ldGhvZDogaW5pdC5tZXRob2QsXG4gICAgICAgICAgYm9keTogaW5pdC5ib2R5LFxuICAgICAgICAgIGNvbnRlbnRUeXBlOiBuZXcgSGVhZGVycyhpbml0LmhlYWRlcnMpLmdldChcImNvbnRlbnQtdHlwZVwiKSxcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBuZXcgUmVzcG9uc2UoXCJ7fVwiLCB7IHN0YXR1czogMjAwIH0pO1xuICAgICAgfVxuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1cywgaGVhZGVyczogeyBsb2NhdGlvbjogXCJodHRwczovL2FwaS56LmFpL3YyXCIgfSB9KTtcbiAgICB9O1xuICAgIGNvbnN0IHJlcyA9IGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL2FwaS56LmFpL3YxXCIsIHtcbiAgICAgIG1ldGhvZDogXCJQT1NUXCIsXG4gICAgICBoZWFkZXJzOiB7IEF1dGhvcml6YXRpb246IFwiQmVhcmVyIGtcIiwgXCJDb250ZW50LVR5cGVcIjogXCJhcHBsaWNhdGlvbi9qc29uXCIgfSxcbiAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHsgYTogMSB9KSxcbiAgICB9LCB7IGZldGNoZXIsIHJlc29sdmVyOiBwdWJsaWNSZXNvbHZlciB9KTtcbiAgICBhc3NlcnRFcXVhbHMocmVzLnN0YXR1cywgMjAwKTtcbiAgICBhc3NlcnRFcXVhbHMoaG9wcy5sZW5ndGgsIDEpO1xuICAgIGFzc2VydEVxdWFscyhob3BzWzBdLm1ldGhvZCwgXCJHRVRcIiwgYHN0YXR1cyAke3N0YXR1c30gZGV2ZSByZWVzY3JldmVyIFBPU1TihpJHRVRgKTtcbiAgICBhc3NlcnRFcXVhbHMoaG9wc1swXS5ib2R5LCBudWxsLCBgc3RhdHVzICR7c3RhdHVzfSBkZXZlIGRlc2NhcnRhciBvIGJvZHlgKTtcbiAgICBhc3NlcnRFcXVhbHMoaG9wc1swXS5jb250ZW50VHlwZSwgbnVsbCwgYHN0YXR1cyAke3N0YXR1c30gZGV2ZSByZW1vdmVyIGNvbnRlbnQtdHlwZWApO1xuICB9XG5cbiAgLy8gMzA3IHByZXNlcnZhIG3DqXRvZG8gZSBib2R5IChyZWRpcmVjdCBzZW0gcmVlc2NyaXRhKS5cbiAgY29uc3QgaG9wczMwNzogQXJyYXk8eyBtZXRob2Q/OiBzdHJpbmc7IGJvZHk/OiB1bmtub3duIH0+ID0gW107XG4gIGNvbnN0IGZldGNoZXIzMDcgPSBhc3luYyAoaW5wdXQ6IHN0cmluZywgaW5pdDogUmVxdWVzdEluaXQpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgaWYgKGlucHV0LmVuZHNXaXRoKFwiL3YyXCIpKSB7XG4gICAgICBob3BzMzA3LnB1c2goeyBtZXRob2Q6IGluaXQubWV0aG9kLCBib2R5OiBpbml0LmJvZHkgfSk7XG4gICAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgICB9XG4gICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1czogMzA3LCBoZWFkZXJzOiB7IGxvY2F0aW9uOiBcImh0dHBzOi8vYXBpLnouYWkvdjJcIiB9IH0pO1xuICB9O1xuICBjb25zdCByZXMzMDcgPSBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9hcGkuei5haS92MVwiLCB7XG4gICAgbWV0aG9kOiBcIlBPU1RcIixcbiAgICBib2R5OiBcInBheWxvYWRcIixcbiAgfSwgeyBmZXRjaGVyOiBmZXRjaGVyMzA3LCByZXNvbHZlcjogcHVibGljUmVzb2x2ZXIgfSk7XG4gIGFzc2VydEVxdWFscyhyZXMzMDcuc3RhdHVzLCAyMDApO1xuICBhc3NlcnRFcXVhbHMoaG9wczMwN1swXS5tZXRob2QsIFwiUE9TVFwiKTtcbiAgYXNzZXJ0RXF1YWxzKGhvcHMzMDdbMF0uYm9keSwgXCJwYXlsb2FkXCIpO1xufSk7XG5cbi8vIEEgZ3VhcmRhIGRlIHRleHRvIMOpIG8gcG9udG8gZGUgbGlnYcOnw6NvIGRvcyBjaGFtYWRvcmVzIChgYWktZ2VuZXJhdGVgLFxuLy8gYGFpLXByb3h5YCwgYGFpLXByb3ZpZGVyc2ApLiBFbGEgw6kgdXNhZGEgc296aW5oYSDigJQgc2VtIEROUyDigJQgcG9ycXVlIG8gcGFzc29cbi8vIGRlIHJlc29sdcOnw6NvIChgdmFsaWRhdGVkQWlGZXRjaGApIGFpbmRhIGRlcGVuZGUgZGUgcHJvdmEgbm8gRWRnZSBSdW50aW1lLlxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogYXNzZXJ0QWlQcm92aWRlckVuZHBvaW50IHJlY3VzYSBtZXRhZGF0YS9sb29wYmFjay9odHRwXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBlbmRwb2ludCBvZiBbXG4gICAgXCJodHRwOi8vMTY5LjI1NC4xNjkuMjU0L2xhdGVzdC9tZXRhLWRhdGEvXCIsXG4gICAgXCJodHRwczovLzEyNy4wLjAuMS92MVwiLFxuICAgIFwiaHR0cDovL2FwaS5kZWVwc2Vlay5jb20vdjEvY2hhdC9jb21wbGV0aW9uc1wiLFxuICBdKSB7XG4gICAgbGV0IHRocmV3ID0gZmFsc2U7XG4gICAgdHJ5IHtcbiAgICAgIGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCk7XG4gICAgfSBjYXRjaCB7XG4gICAgICB0aHJldyA9IHRydWU7XG4gICAgfVxuICAgIGFzc2VydCh0aHJldywgYGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludCBkZXZlcmlhIHJlY3VzYXIgJHtlbmRwb2ludH1gKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludCBhY2VpdGEgb3MgZW5kcG9pbnRzIHDDumJsaWNvcyBlbSBwcm9kdcOnw6NvXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBlbmRwb2ludCBvZiBQUk9WSURFUl9FTkRQT0lOVFMpIHtcbiAgICBjb25zdCB1cmwgPSBhc3NlcnRBaVByb3ZpZGVyRW5kcG9pbnQoZW5kcG9pbnQpO1xuICAgIGFzc2VydEVxdWFscyh1cmwuaG9zdG5hbWUsIG5ldyBVUkwoZW5kcG9pbnQpLmhvc3RuYW1lKTtcbiAgfVxufSk7XG5cbi8vIOKUgOKUgCBJQS0wMTc6IHbDrW5jdWxvIGNyZWRlbmNpYWwg4oaUIGhvc3Qg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXG5cbkRlbm8udGVzdChcIklBLTAxNzogdG9kbyBzZWNyZXQgZGEgYWxsb3dsaXN0IHRlbSBob3N0IHZpbmN1bGFkbyAoZSBzw7MgZWxlcylcIiwgKCkgPT4ge1xuICBhc3NlcnRFcXVhbHMoXG4gICAgT2JqZWN0LmtleXMoQUlfUFJPVklERVJfU0VDUkVUX0hPU1RTKS5zb3J0KCksXG4gICAgWy4uLkFJX1BST1ZJREVSX1NFQ1JFVF9BTExPV0xJU1RdLnNvcnQoKSxcbiAgKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS0wMTc6IGNoYXZlIHPDsyBwYXNzYSBubyBob3N0IGRvIHByw7NwcmlvIHByb3ZlZG9yIChlbmRwb2ludHMgZGUgcHJvZHXDp8OjbylcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IFtub21lLCBlbmRwb2ludF0gb2YgW1xuICAgIFtcIkdMTV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9hcGkuei5haS9hcGkvY29kaW5nL3BhYXMvdjQvY2hhdC9jb21wbGV0aW9uc1wiXSxcbiAgICBbXCJPUEVOUk9VVEVSX0FQSV9LRVlcIiwgXCJodHRwczovL29wZW5yb3V0ZXIuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnNcIl0sXG4gICAgW1wiREVFUFNFRUtfQVBJX0tFWVwiLCBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIkxPVkFCTEVfQVBJX0tFWVwiLCBcImh0dHBzOi8vYWkuZ2F0ZXdheS5sb3ZhYmxlLmRldi92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9BUEkuT1BFTkFJLkNPTS4vdjEvY2hhdC9jb21wbGV0aW9uc1wiXSwgLy8gY2FpeGEgZSBwb250byBmaW5hbCBub3JtYWxpemFkb3NcbiAgXSkge1xuICAgIGNvbnN0IHIgPSB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXRCaW5kaW5nKG5vbWUsIGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMoci5vaywgdHJ1ZSwgYCR7bm9tZX0g4oaSICR7ZW5kcG9pbnR9YCk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS0wMTc6IGNoYXZlIHBhcmEgb3V0cm8gaG9zdCwgc3ViZG9tw61uaW8sIHN1Zml4byBvdSBodHRwIMOpIHJlY3VzYWRhXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBbbm9tZSwgZW5kcG9pbnRdIG9mIFtcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8vZXZpbC5leGFtcGxlLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9hcGkub3BlbmFpLmNvbS5ldmlsLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8veC5hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHA6Ly9hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MVwiXSwgLy8gaG9zdCBkZSBPVVRSTyBwcm92ZWRvclxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwibsOjbyDDqSB1cmxcIl0sXG4gICAgW1wiU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLCBcImh0dHBzOi8vYXBpLm9wZW5haS5jb20vdjFcIl0sIC8vIGZvcmEgZGEgYWxsb3dsaXN0XG4gICAgW1wiXCIsIFwiaHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgXSkge1xuICAgIGNvbnN0IHIgPSB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXRCaW5kaW5nKG5vbWUsIGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMoci5vaywgZmFsc2UsIGAke25vbWV9IOKGkiAke2VuZHBvaW50fWApO1xuICAgIGlmICghci5vaykgYXNzZXJ0KCFyLnJlYXNvbi5pbmNsdWRlcyhlbmRwb2ludCksIFwibyBtb3Rpdm8gbsOjbyBwb2RlIHJlcGV0aXIgYSBVUkxcIik7XG4gIH1cbn0pO1xuIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiJBQUFBLFNBQVMsTUFBTSxFQUFFLFlBQVksUUFBUSw4Q0FBOEM7QUFDbkYsU0FDRSw0QkFBNEIsRUFDNUIsd0JBQXdCLEVBQ3hCLHdCQUF3QixFQUN4QiwwQkFBMEIsRUFDMUIsa0NBQWtDLEVBQ2xDLCtCQUErQixFQUMvQiw0QkFBNEIsRUFDNUIsZ0JBQWdCLFFBQ1gsMkJBQTJCO0FBRWxDLE1BQU0scUJBQXFCO0VBQ3pCO0VBQ0E7RUFDQTtDQUNEO0FBRUQsZ0ZBQWdGLEdBQ2hGLE1BQU0saUJBQWlCLE9BQU8sWUFBa0Q7SUFBQztHQUFnQjtBQUNqRyxNQUFNLGNBQWMsQ0FBQyxZQUFpQyxVQUF3QztBQUU5RixLQUFLLElBQUksQ0FBQyxnRkFBZ0Y7RUFDeEYsS0FBSyxNQUFNLFlBQVksbUJBQW9CO0lBQ3pDLGFBQWEsMkJBQTJCLFVBQVUsRUFBRSxFQUFFLE1BQU07RUFDOUQ7RUFFQSxLQUFLLE1BQU0sWUFBWTtJQUNyQjtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7R0FDRCxDQUFFO0lBQ0QsTUFBTSxTQUFTLDJCQUEyQjtJQUMxQyxhQUFhLE9BQU8sRUFBRSxFQUFFLE9BQU87RUFDakM7QUFDRjtBQUVBLEtBQUssSUFBSSxDQUFDLHFGQUFxRjtFQUM3RixLQUFLLE1BQU0sWUFBWTtJQUNyQjtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0dBQ0QsQ0FBRTtJQUNELE1BQU0sU0FBUywyQkFBMkI7SUFDMUMsYUFBYSxPQUFPLEVBQUUsRUFBRSxPQUFPO0VBQ2pDO0FBQ0Y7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
// denoCacheMetadata=2041168621433640756,17429058179329746387