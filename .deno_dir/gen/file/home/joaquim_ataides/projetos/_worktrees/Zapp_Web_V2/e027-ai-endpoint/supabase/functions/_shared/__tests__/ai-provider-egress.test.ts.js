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
    "https://0x7f.1/v1",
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
Deno.test("E027: host fora do formato permitido é recusado (percent-encoding, full-width, IP abreviado)", ()=>{
  for (const endpoint of [
    // o parser WHATWG converte estes três em 127.0.0.1 — a guarda tem de ver o texto.
    "https://%31%32%37.0.0.1/v1",
    "https://%4c%4f%43%41%4c%48%4f%53%54/v1",
    "https://\uff11\uff12\uff17.0.0.1/v1",
    "https://127.1/v1",
    "https://127.0.0.1:443/v1",
    "https://localhost./v1",
    "https://localhost/v1",
    "https://10.0.0.7/v1",
    "https://0x7f.1/v1",
    "https:\\evil.com/v1",
    "https://evil.com\\\\@api.openai.com/v1",
    "https://api..openai.com/v1",
    "https://-api.openai.com/v1",
    "https://api.openai.com |evil/v1"
  ]){
    const result = validateAiProviderEndpoint(endpoint);
    assertEquals(result.ok, false, `deveria recusar ${endpoint}`);
  }
});
Deno.test("E027: provedores reais continuam aceitos (incluindo punycode e :443)", ()=>{
  for (const endpoint of [
    ...PROVIDER_ENDPOINTS,
    "https://api.openai.com/v1/chat/completions",
    "https://api.groq.com/openai/v1/chat/completions",
    "https://ai.gateway.lovable.dev/v1",
    "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    "https://api.deepseek.com:443/v1",
    "https://xn--bcher-kva.example.com/v1",
    "https://api-v2.example.com/v1/v1.0",
    "https://a.b.co/v1?x=1"
  ]){
    assertEquals(validateAiProviderEndpoint(endpoint).ok, true, endpoint);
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDI3LWFpLWVuZHBvaW50L3N1cGFiYXNlL2Z1bmN0aW9ucy9fc2hhcmVkL19fdGVzdHNfXy9haS1wcm92aWRlci1lZ3Jlc3MudGVzdC50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBhc3NlcnQsIGFzc2VydEVxdWFscyB9IGZyb20gXCJodHRwczovL2Rlbm8ubGFuZC9zdGRAMC4yMjQuMC9hc3NlcnQvbW9kLnRzXCI7XG5pbXBvcnQge1xuICBBSV9QUk9WSURFUl9TRUNSRVRfQUxMT1dMSVNULFxuICBBSV9QUk9WSURFUl9TRUNSRVRfSE9TVFMsXG4gIGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludCxcbiAgdmFsaWRhdGVBaVByb3ZpZGVyRW5kcG9pbnQsXG4gIHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQsXG4gIHZhbGlkYXRlQWlQcm92aWRlclNlY3JldEJpbmRpbmcsXG4gIHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUsXG4gIHZhbGlkYXRlZEFpRmV0Y2gsXG59IGZyb20gXCIuLi9haS1wcm92aWRlci1lZ3Jlc3MudHNcIjtcblxuY29uc3QgUFJPVklERVJfRU5EUE9JTlRTID0gW1xuICBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCIsXG4gIFwiaHR0cHM6Ly9hcGkuei5haS9hcGkvY29kaW5nL3BhYXMvdjQvY2hhdC9jb21wbGV0aW9uc1wiLFxuICBcImh0dHBzOi8vb3BlbnJvdXRlci5haS9hcGkvdjEvY2hhdC9jb21wbGV0aW9uc1wiLFxuXTtcblxuLyoqIFJlc29sdmVyIGRlIHRlc3RlOiBudW5jYSB0b2NhIGEgcmVkZSAobyBDSSByb2RhIGNvbSAtLWFsbG93LW5ldD0xMjcuMC4wLjEpLiAqL1xuY29uc3QgcHVibGljUmVzb2x2ZXIgPSBhc3luYyAoX2hvc3RuYW1lOiBzdHJpbmcpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PiBbXCI5My4xODQuMjE2LjM0XCJdO1xuY29uc3QgcmVzb2x2ZXJGb3IgPSAoYWRkcmVzc2VzOiByZWFkb25seSBzdHJpbmdbXSkgPT4gYXN5bmMgKCk6IFByb21pc2U8cmVhZG9ubHkgc3RyaW5nW10+ID0+IGFkZHJlc3NlcztcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogZW5kcG9pbnQgZGUgcHJvdmVkb3IgZXhpZ2UgaHR0cHMgcMO6YmxpY28gc2VtIGNyZWRlbmNpYWwvcG9ydGFcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IGVuZHBvaW50IG9mIFBST1ZJREVSX0VORFBPSU5UUykge1xuICAgIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCkub2ssIHRydWUsIGVuZHBvaW50KTtcbiAgfVxuXG4gIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgW1xuICAgIFwiaHR0cDovL2FwaS5kZWVwc2Vlay5jb20vdjEvY2hhdC9jb21wbGV0aW9uc1wiLCAvLyBodHRwXG4gICAgXCJodHRwczovL3VzZXI6cGFzc0BhcGkub3BlbmFpLmNvbS92MVwiLCAvLyBjcmVkZW5jaWFsIGVtYnV0aWRhXG4gICAgXCJodHRwczovL2FwaS5vcGVuYWkuY29tOjgwODAvdjFcIiwgLy8gcG9ydGEgbsOjbyBwYWRyw6NvXG4gICAgXCJodHRwczovL2xvY2FsaG9zdC92MVwiLFxuICAgIFwiaHR0cHM6Ly8weDdmLjEvdjFcIiwgLy8gaG9zdG5hbWUgaW50ZXJub1xuICAgIFwiaHR0cHM6Ly9hcGkuaW50ZXJuYWwvdjFcIiwgLy8gc3VmaXhvIGludGVybm9cbiAgICBcImh0dHBzOi8vYXBpLmxvY2FsL3YxXCIsIC8vIHN1Zml4byBpbnRlcm5vXG4gICAgXCJodHRwczovL2FwaVwiLCAvLyBzZW0gZG9tw61uaW8gcMO6YmxpY29cbiAgICBcIm5vdCBhIHVybFwiLFxuICAgIFwiXCIsXG4gIF0pIHtcbiAgICBjb25zdCByZXN1bHQgPSB2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCk7XG4gICAgYXNzZXJ0RXF1YWxzKHJlc3VsdC5vaywgZmFsc2UsIGVuZHBvaW50KTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IGVuZHBvaW50IGRlIHByb3ZlZG9yIGJsb3F1ZWlhIElQIHByaXZhZG8vbGl0ZXJhbC9sb29wYmFjay9tZXRhZGF0YVwiLCAoKSA9PiB7XG4gIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgW1xuICAgIFwiaHR0cHM6Ly8xMjcuMC4wLjEvdjFcIixcbiAgICBcImh0dHBzOi8vMTY5LjI1NC4xNjkuMjU0L2xhdGVzdC9tZXRhLWRhdGEvXCIsXG4gICAgXCJodHRwczovLzEwLjAuMC4xL3YxXCIsXG4gICAgXCJodHRwczovLzE5Mi4xNjguMC4xL3YxXCIsXG4gICAgXCJodHRwczovLzE3Mi4xNi4wLjEvdjFcIixcbiAgICBcImh0dHBzOi8vWzo6MV0vdjFcIixcbiAgICBcImh0dHBzOi8vW2ZjMDA6OjFdL3YxXCIsXG4gICAgXCJodHRwczovLzkzLjE4NC4yMTYuMzQvdjFcIiwgLy8gSVAgcMO6YmxpY28gbGl0ZXJhbCAocHJvdmVkb3IgZGV2ZSBzZXIgbm9tZSBETlMpXG4gIF0pIHtcbiAgICBjb25zdCByZXN1bHQgPSB2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCk7XG4gICAgYXNzZXJ0RXF1YWxzKHJlc3VsdC5vaywgZmFsc2UsIGVuZHBvaW50KTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IHNlY3JldCBmb3JhIGRhIEFMTE9XTElTVCBkZSBwcm92ZWRvciDDqSByZWN1c2Fkb1wiLCAoKSA9PiB7XG4gIC8vIEFsbG93bGlzdCDDqSBQT1NJVElWQTogbyBxdWUgbsOjbyDDqSBjcmVkZW5jaWFsIGRlIHByb3ZlZG9yIGNvbmhlY2lkYSBuw6NvIHBhc3NhIOKAlFxuICAvLyBpbmNsdXNpdmUgc2VjcmV0cyBkZSBpbmZyYWVzdHJ1dHVyYSBxdWUgbmluZ3XDqW0gZW51bWVyb3UgbnVtYSBsaXN0YSBuZWdhdGl2YS5cbiAgZm9yIChjb25zdCBuYW1lIG9mIFtcbiAgICBcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIixcbiAgICBcIlNVUEFCQVNFX0FOT05fS0VZXCIsXG4gICAgXCJFVk9MVVRJT05fQVBJX0tFWVwiLFxuICAgIFwiRVZPTFVUSU9OX0lOU1RBTkNFX1RPS0VOXCIsXG4gICAgXCJDUk9OX1NFQ1JFVFwiLFxuICAgIFwiUFJFVklFV19FR1JFU1NfU0hBUkVEX1NFQ1JFVFwiLFxuICAgIFwiVEFMS1hfRU5HSU5FX0pXVFwiLFxuICAgIFwiUkVTRU5EX0FQSV9LRVlcIixcbiAgICBcIlBST01PR0lGVFNfU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLFxuICAgIC8vIG7Do28gZW51bWVyYWRvcyBlbSBsaXN0YSBuZWdhdGl2YSBuZW5odW1hIOKAlCBhIGJsb2NrbGlzdCBhbnRpZ2EgZGVpeGF2YSBwYXNzYXI6XG4gICAgXCJHSVRIVUJfVE9LRU5cIixcbiAgICBcIlRZUEVTX1NZTkNfUFJfVE9LRU5cIixcbiAgICBcIkVYVEVSTkFMX1NVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIixcbiAgICBcIlpBUFBfREFSS0JMVUVfUFJFTUlVTV9UT0tFTlwiLFxuICAgIFwiQ0hBVkVfSU5WRU5UQURBXCIsXG4gIF0pIHtcbiAgICBjb25zdCByZXN1bHQgPSB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXROYW1lKG5hbWUpO1xuICAgIGFzc2VydEVxdWFscyhyZXN1bHQub2ssIGZhbHNlLCBuYW1lKTtcbiAgfVxuXG4gIGZvciAoY29uc3QgbmFtZSBvZiBBSV9QUk9WSURFUl9TRUNSRVRfQUxMT1dMSVNUKSB7XG4gICAgYXNzZXJ0RXF1YWxzKHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUobmFtZSkub2ssIHRydWUsIG5hbWUpO1xuICB9XG4gIGZvciAoY29uc3QgbmFtZSBvZiBbXCJERUVQU0VFS19BUElfS0VZXCIsIFwiR0xNX0FQSV9LRVlcIiwgXCJPUEVOUk9VVEVSX0FQSV9LRVlcIiwgXCJMT1ZBQkxFX0FQSV9LRVlcIl0pIHtcbiAgICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZShuYW1lKS5vaywgdHJ1ZSwgbmFtZSk7XG4gIH1cblxuICAvLyBBdXNlbnRlL3ZhemlvL2ludsOhbGlkb1xuICBmb3IgKGNvbnN0IG5hbWUgb2YgW1wiXCIsIFwiICAgXCIsIFwiZGVlcHNlZWtfYXBpX2tleVwiLCBcIkNIQVZFIENPTSBFU1BBw4dPXCIsIFwiMUNIQVZFXCJdKSB7XG4gICAgYXNzZXJ0RXF1YWxzKHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUobmFtZSkub2ssIGZhbHNlLCBuYW1lKTtcbiAgfVxuICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZShudWxsKS5vaywgZmFsc2UpO1xuICBhc3NlcnRFcXVhbHModmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZSh1bmRlZmluZWQpLm9rLCBmYWxzZSk7XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogaG9zdG5hbWUgcXVlIFJFU09MVkUgcGFyYSBJUCBwcml2YWRvIMOpIGJsb3F1ZWFkbyBhbnRlcyBkbyBmZXRjaFwiLCBhc3luYyAoKSA9PiB7XG4gIC8vIE8gdGV4dG8gZGEgVVJMIChgMTI3LjAuMC4xLm5pcC5pb2ApIMOpIHVtIGhvc3RuYW1lIHDDumJsaWNvIHbDoWxpZG8g4oCUIHPDsyBhXG4gIC8vIHJlc29sdcOnw6NvIEROUyByZXZlbGEgcXVlIGVsZSBhcG9udGEgcGFyYSBsb29wYmFjay5cbiAgYXNzZXJ0RXF1YWxzKHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50KFwiaHR0cHM6Ly8xMjcuMC4wLjEubmlwLmlvL3YxXCIpLm9rLCB0cnVlKTtcblxuICBmb3IgKGNvbnN0IGFkZHJlc3NlcyBvZiBbXG4gICAgW1wiMTI3LjAuMC4xXCJdLFxuICAgIFtcIjE2OS4yNTQuMTY5LjI1NFwiXSxcbiAgICBbXCIxMC4wLjAuMVwiXSxcbiAgICBbXCIxNzIuMTYuMC4xXCJdLFxuICAgIFtcIjE5Mi4xNjguMC4xXCJdLFxuICAgIFtcIjo6MVwiXSxcbiAgICBbXCJmZDAwOjoxXCJdLFxuICAgIFtcIjkzLjE4NC4yMTYuMzRcIiwgXCIxMjcuMC4wLjFcIl0sIC8vIG1pc3R1cmEgcMO6YmxpY28gKyBwcml2YWRvXG4gIF0pIHtcbiAgICBsZXQgY2FsbGVkID0gZmFsc2U7XG4gICAgY29uc3QgZmV0Y2hlciA9IGFzeW5jICgpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgICBjYWxsZWQgPSB0cnVlO1xuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShcInt9XCIsIHsgc3RhdHVzOiAyMDAgfSk7XG4gICAgfTtcbiAgICBsZXQgdGhyZXcgPSBmYWxzZTtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vMTI3LjAuMC4xLm5pcC5pby92MVwiLCB7IG1ldGhvZDogXCJQT1NUXCIgfSwge1xuICAgICAgICBmZXRjaGVyLFxuICAgICAgICByZXNvbHZlcjogcmVzb2x2ZXJGb3IoYWRkcmVzc2VzKSxcbiAgICAgIH0pO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhyZXcgPSB0cnVlO1xuICAgIH1cbiAgICBhc3NlcnQodGhyZXcsIGBkZXZlcmlhIGxhbsOnYXIgcGFyYSByZXNvbHXDp8OjbyAke2FkZHJlc3Nlcy5qb2luKFwiLFwiKX1gKTtcbiAgICBhc3NlcnRFcXVhbHMoY2FsbGVkLCBmYWxzZSwgYGZldGNoZXIgbsOjbyBwb2RlIHNlciBjaGFtYWRvICgke2FkZHJlc3Nlcy5qb2luKFwiLFwiKX0pYCk7XG4gIH1cblxuICAvLyBPIG1lc21vIGhvc3QgY29tIHJlc29sdcOnw6NvIHDDumJsaWNhIHBhc3NhIGUgZGV2b2x2ZSBvcyBlbmRlcmXDp29zIHZhbGlkYWRvcy5cbiAgY29uc3QgcmVzb2x1dGlvbiA9IGF3YWl0IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQoXG4gICAgXCJodHRwczovL2FwaS5kZWVwc2Vlay5jb20vdjEvY2hhdC9jb21wbGV0aW9uc1wiLFxuICAgIHJlc29sdmVyRm9yKFtcIjkzLjE4NC4yMTYuMzRcIl0pLFxuICApO1xuICBhc3NlcnRFcXVhbHMocmVzb2x1dGlvbi5vaywgdHJ1ZSk7XG59KTtcblxuRGVuby50ZXN0KFwiSUEtRUdSRVNTLTAwMTogZmFsaGEgb3UgcmVzcG9zdGEgdmF6aWEgZGUgRE5TIGJsb3F1ZWlhIChmYWlsLWNsb3NlZClcIiwgYXN5bmMgKCkgPT4ge1xuICBmb3IgKGNvbnN0IHJlc29sdmVyIG9mIFtcbiAgICBhc3luYyAoKTogUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT4gPT4gW10sXG4gICAgYXN5bmMgKCk6IFByb21pc2U8cmVhZG9ubHkgc3RyaW5nW10+ID0+IHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIk5YRE9NQUlOXCIpO1xuICAgIH0sXG4gIF0pIHtcbiAgICBsZXQgY2FsbGVkID0gZmFsc2U7XG4gICAgY29uc3QgZmV0Y2hlciA9IGFzeW5jICgpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgICBjYWxsZWQgPSB0cnVlO1xuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShcInt9XCIsIHsgc3RhdHVzOiAyMDAgfSk7XG4gICAgfTtcbiAgICBsZXQgdGhyZXcgPSBmYWxzZTtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MVwiLCB7IG1ldGhvZDogXCJQT1NUXCIgfSwgeyBmZXRjaGVyLCByZXNvbHZlciB9KTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHRocmV3ID0gdHJ1ZTtcbiAgICB9XG4gICAgYXNzZXJ0KHRocmV3LCBcInJlc29sdcOnw6NvIHZhemlhL2Vycm8gZGV2ZSBsYW7Dp2FyXCIpO1xuICAgIGFzc2VydEVxdWFscyhjYWxsZWQsIGZhbHNlLCBcImZldGNoZXIgbsOjbyBwb2RlIHNlciBjaGFtYWRvIHF1YW5kbyBvIEROUyBuw6NvIHZhbGlkYVwiKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IEROUyByZWJpbmRpbmcg4oCUIGhvc3QgcXVlIHRyb2NhIGRlIGVuZGVyZcOnbyDDqSBibG9xdWVhZG9cIiwgYXN5bmMgKCkgPT4ge1xuICAvLyBBbHRlcm5hIHDDumJsaWNvIOKGkiBwcml2YWRvIGVudHJlIGFzIGR1YXMgY29uc3VsdGFzIGZlaXRhcyBhbnRlcyBkbyBlbnZpby5cbiAgbGV0IHF1ZXJpZXMgPSAwO1xuICBjb25zdCBmbGlwcGluZ1Jlc29sdmVyID0gYXN5bmMgKCk6IFByb21pc2U8cmVhZG9ubHkgc3RyaW5nW10+ID0+IHtcbiAgICBxdWVyaWVzICs9IDE7XG4gICAgcmV0dXJuIHF1ZXJpZXMgPT09IDEgPyBbXCI5My4xODQuMjE2LjM0XCJdIDogW1wiMTI3LjAuMC4xXCJdO1xuICB9O1xuICBsZXQgY2FsbGVkID0gZmFsc2U7XG4gIGNvbnN0IGZldGNoZXIgPSBhc3luYyAoKTogUHJvbWlzZTxSZXNwb25zZT4gPT4ge1xuICAgIGNhbGxlZCA9IHRydWU7XG4gICAgcmV0dXJuIG5ldyBSZXNwb25zZShcInt9XCIsIHsgc3RhdHVzOiAyMDAgfSk7XG4gIH07XG4gIGxldCB0aHJldyA9IGZhbHNlO1xuICB0cnkge1xuICAgIGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL3JlYmluZC5leGFtcGxlLmNvbS92MVwiLCB7IG1ldGhvZDogXCJQT1NUXCIgfSwge1xuICAgICAgZmV0Y2hlcixcbiAgICAgIHJlc29sdmVyOiBmbGlwcGluZ1Jlc29sdmVyLFxuICAgIH0pO1xuICB9IGNhdGNoIHtcbiAgICB0aHJldyA9IHRydWU7XG4gIH1cbiAgYXNzZXJ0KHRocmV3LCBcInJlc29sdcOnw6NvIHF1ZSBtdWRhIGFudGVzIGRvIGVudmlvIGRldmUgbGFuw6dhclwiKTtcbiAgYXNzZXJ0RXF1YWxzKGNhbGxlZCwgZmFsc2UsIFwiZmV0Y2hlciBuw6NvIHBvZGUgc2VyIGNoYW1hZG8gY29tIEROUyBpbnN0w6F2ZWxcIik7XG5cbiAgLy8gQ29uanVudG8gZGUgZW5kZXJlw6dvcyBkaWZlcmVudGUgKHNlbSBlbmRlcmXDp28gcHJpdmFkbykgdGFtYsOpbSDDqSByZWJpbmRpbmcuXG4gIGxldCBzZWVuID0gMDtcbiAgY29uc3Qgcm90YXRpbmdSZXNvbHZlciA9IGFzeW5jICgpOiBQcm9taXNlPHJlYWRvbmx5IHN0cmluZ1tdPiA9PiB7XG4gICAgc2VlbiArPSAxO1xuICAgIHJldHVybiBzZWVuID09PSAxID8gW1wiOTMuMTg0LjIxNi4zNFwiXSA6IFtcIjkzLjE4NC4yMTYuMzVcIl07XG4gIH07XG4gIGxldCB0aHJld1JvdGF0aW5nID0gZmFsc2U7XG4gIHRyeSB7XG4gICAgYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vcmViaW5kLmV4YW1wbGUuY29tL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgICBmZXRjaGVyLFxuICAgICAgcmVzb2x2ZXI6IHJvdGF0aW5nUmVzb2x2ZXIsXG4gICAgfSk7XG4gIH0gY2F0Y2gge1xuICAgIHRocmV3Um90YXRpbmcgPSB0cnVlO1xuICB9XG4gIGFzc2VydCh0aHJld1JvdGF0aW5nLCBcImNvbmp1bnRvIGRlIGVuZGVyZcOnb3MgZGlmZXJlbnRlIG5hIHZhbGlkYcOnw6NvIGRldmUgbGFuw6dhclwiKTtcblxuICAvLyBEdXJhbnRlIGEgcmVxdWlzacOnw6NvIChyZWRpcmVjdCBtZXNtbyBob3N0KTogbyBjb25qdW50byB0ZW0gZGUgY29udGludWFyIGlndWFsLlxuICBsZXQgY2FsbHMgPSAwO1xuICBjb25zdCBkdXJpbmdSZXF1ZXN0UmVzb2x2ZXIgPSBhc3luYyAoKTogUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT4gPT4ge1xuICAgIGNhbGxzICs9IDE7XG4gICAgcmV0dXJuIGNhbGxzIDw9IDIgPyBbXCI5My4xODQuMjE2LjM0XCJdIDogW1wiMTAuMC4wLjdcIl07XG4gIH07XG4gIGxldCByZWRpcmVjdEZldGNoZWQgPSAwO1xuICBjb25zdCByZWRpcmVjdEZldGNoZXIgPSBhc3luYyAoaW5wdXQ6IHN0cmluZyk6IFByb21pc2U8UmVzcG9uc2U+ID0+IHtcbiAgICByZWRpcmVjdEZldGNoZWQgKz0gMTtcbiAgICBpZiAoaW5wdXQuZW5kc1dpdGgoXCIvdjFcIikpIHtcbiAgICAgIHJldHVybiBuZXcgUmVzcG9uc2UobnVsbCwgeyBzdGF0dXM6IDMwMiwgaGVhZGVyczogeyBsb2NhdGlvbjogXCJodHRwczovL3JlYmluZC5leGFtcGxlLmNvbS92MlwiIH0gfSk7XG4gICAgfVxuICAgIHJldHVybiBuZXcgUmVzcG9uc2UoXCJ7fVwiLCB7IHN0YXR1czogMjAwIH0pO1xuICB9O1xuICBsZXQgdGhyZXdEdXJpbmcgPSBmYWxzZTtcbiAgdHJ5IHtcbiAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9yZWJpbmQuZXhhbXBsZS5jb20vdjFcIiwgeyBtZXRob2Q6IFwiUE9TVFwiIH0sIHtcbiAgICAgIGZldGNoZXI6IHJlZGlyZWN0RmV0Y2hlcixcbiAgICAgIHJlc29sdmVyOiBkdXJpbmdSZXF1ZXN0UmVzb2x2ZXIsXG4gICAgfSk7XG4gIH0gY2F0Y2gge1xuICAgIHRocmV3RHVyaW5nID0gdHJ1ZTtcbiAgfVxuICBhc3NlcnQodGhyZXdEdXJpbmcsIFwiRE5TIHF1ZSBtdWRhIG5vIG1laW8gZGEgcmVxdWlzacOnw6NvIGRldmUgbGFuw6dhclwiKTtcbiAgYXNzZXJ0RXF1YWxzKHJlZGlyZWN0RmV0Y2hlZCwgMSwgXCJvIGRlc3Rpbm8gZG8gcmVkaXJlY3QgbsOjbyBwb2RlIHNlciBjaGFtYWRvXCIpO1xufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IHZhbGlkYXRlZEFpRmV0Y2ggc2VndWUgcmVkaXJlY3QgbWVzbWEgb3JpZ2VtIGUgYmxvcXVlaWEgcHJpdmFkby9vdXRyYSBvcmlnZW1cIiwgYXN5bmMgKCkgPT4ge1xuICAvLyBSZWRpcmVjdCBwYXJhIGEgTUVTTUEgb3JpZ2VtIOKGkiBzZWd1aWRvLlxuICBjb25zdCBjYWxsczogc3RyaW5nW10gPSBbXTtcbiAgY29uc3Qgb2tGZXRjaGVyID0gYXN5bmMgKGlucHV0OiBzdHJpbmcpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgY2FsbHMucHVzaChpbnB1dCk7XG4gICAgaWYgKGlucHV0LmVuZHNXaXRoKFwiL3YyXCIpKSB7XG4gICAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgICB9XG4gICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1czogMzAyLCBoZWFkZXJzOiB7IGxvY2F0aW9uOiBcImh0dHBzOi8vYXBpLnouYWkvdjJcIiB9IH0pO1xuICB9O1xuICBjb25zdCBvayA9IGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL2FwaS56LmFpL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgZmV0Y2hlcjogb2tGZXRjaGVyLFxuICAgIHJlc29sdmVyOiBwdWJsaWNSZXNvbHZlcixcbiAgfSk7XG4gIGFzc2VydEVxdWFscyhvay5zdGF0dXMsIDIwMCk7XG4gIGFzc2VydEVxdWFscyhjYWxscy5sZW5ndGgsIDIsIFwiZGV2ZXJpYSBzZWd1aXIgdW0gcmVkaXJlY3QgbWVzbWEtb3JpZ2VtXCIpO1xuXG4gIC8vIFJlZGlyZWN0IHBhcmEgT1VUUkEgb3JpZ2VtIHDDumJsaWNhIOKGkiBibG9xdWVhZG8gQU5URVMgZG8gc2VndW5kbyBmZXRjaDpcbiAgLy8gQXV0aG9yaXphdGlvbiBkYSBBUEkga2V5IG51bmNhIGNoZWdhIGEgb3V0cm8gaG9zdC5cbiAgY29uc3QgY3Jvc3NPcmlnaW5DYWxsczogc3RyaW5nW10gPSBbXTtcbiAgY29uc3QgY3Jvc3NGZXRjaGVyID0gYXN5bmMgKGlucHV0OiBzdHJpbmcpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgY3Jvc3NPcmlnaW5DYWxscy5wdXNoKGlucHV0KTtcbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKG51bGwsIHsgc3RhdHVzOiAzMDIsIGhlYWRlcnM6IHsgbG9jYXRpb246IFwiaHR0cHM6Ly9vcGVucm91dGVyLmFpL2FwaS92MS9jaGF0L2NvbXBsZXRpb25zXCIgfSB9KTtcbiAgfTtcbiAgbGV0IHRocmV3Q3Jvc3MgPSBmYWxzZTtcbiAgdHJ5IHtcbiAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFxuICAgICAgXCJodHRwczovL2FwaS56LmFpL3YxXCIsXG4gICAgICB7IG1ldGhvZDogXCJQT1NUXCIsIGhlYWRlcnM6IHsgQXV0aG9yaXphdGlvbjogXCJCZWFyZXIgc2VncmVkb1wiIH0gfSxcbiAgICAgIHsgZmV0Y2hlcjogY3Jvc3NGZXRjaGVyLCByZXNvbHZlcjogcHVibGljUmVzb2x2ZXIgfSxcbiAgICApO1xuICB9IGNhdGNoIHtcbiAgICB0aHJld0Nyb3NzID0gdHJ1ZTtcbiAgfVxuICBhc3NlcnQodGhyZXdDcm9zcywgXCJyZWRpcmVjdCBwYXJhIG91dHJhIG9yaWdlbSBkZXZlIGxhbsOnYXJcIik7XG4gIGFzc2VydEVxdWFscyhjcm9zc09yaWdpbkNhbGxzLmxlbmd0aCwgMSwgXCJvIGhvc3QgZGUgZGVzdGlubyBuw6NvIHBvZGUgc2VyIGNoYW1hZG9cIik7XG4gIGFzc2VydEVxdWFscyhjcm9zc09yaWdpbkNhbGxzWzBdLCBcImh0dHBzOi8vYXBpLnouYWkvdjFcIik7XG5cbiAgLy8gUmVkaXJlY3QgcGFyYSBJUCBwcml2YWRvIOKGkiBibG9xdWVhZG8gY29tIHRocm93IChzZW0gc2VndW5kbyBmZXRjaCkuXG4gIGxldCBldmlsQ2FsbHMgPSAwO1xuICBjb25zdCBldmlsRmV0Y2hlciA9IGFzeW5jICgpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgZXZpbENhbGxzICs9IDE7XG4gICAgcmV0dXJuIG5ldyBSZXNwb25zZShudWxsLCB7IHN0YXR1czogMzAyLCBoZWFkZXJzOiB7IGxvY2F0aW9uOiBcImh0dHA6Ly8xNjkuMjU0LjE2OS4yNTQvbGF0ZXN0L21ldGEtZGF0YS9cIiB9IH0pO1xuICB9O1xuICBsZXQgdGhyZXcgPSBmYWxzZTtcbiAgdHJ5IHtcbiAgICBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9vcGVucm91dGVyLmFpL2FwaS92MS9jaGF0L2NvbXBsZXRpb25zXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgICBmZXRjaGVyOiBldmlsRmV0Y2hlcixcbiAgICAgIHJlc29sdmVyOiBwdWJsaWNSZXNvbHZlcixcbiAgICB9KTtcbiAgfSBjYXRjaCB7XG4gICAgdGhyZXcgPSB0cnVlO1xuICB9XG4gIGFzc2VydCh0aHJldywgXCJyZWRpcmVjdCBwYXJhIGRlc3Rpbm8gcHJpdmFkbyBkZXZlIGxhbsOnYXJcIik7XG4gIGFzc2VydEVxdWFscyhldmlsQ2FsbHMsIDEsIFwibyBkZXN0aW5vIHByaXZhZG8gZG8gcmVkaXJlY3QgbsOjbyBwb2RlIHNlciBjaGFtYWRvXCIpO1xuXG4gIC8vIFJlZGlyZWN0IHBhcmEgaG9zdCBQw5pCTElDTyBxdWUgcmVzb2x2ZSBwYXJhIElQIHByaXZhZG8g4oaSIGJsb3F1ZWFkbyBwb3IgRE5TLlxuICBsZXQgcmViaW5kQ2FsbHMgPSAwO1xuICBjb25zdCByZWJpbmRGZXRjaGVyID0gYXN5bmMgKGlucHV0OiBzdHJpbmcpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgcmViaW5kQ2FsbHMgKz0gMTtcbiAgICBpZiAoaW5wdXQuZW5kc1dpdGgoXCIvdjFcIikpIHtcbiAgICAgIHJldHVybiBuZXcgUmVzcG9uc2UobnVsbCwgeyBzdGF0dXM6IDMwMiwgaGVhZGVyczogeyBsb2NhdGlvbjogXCJodHRwczovLzEyNy4wLjAuMS5uaXAuaW8vdjJcIiB9IH0pO1xuICAgIH1cbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgfTtcbiAgY29uc3QgbWl4ZWRSZXNvbHZlciA9IGFzeW5jIChob3N0bmFtZTogc3RyaW5nKTogUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT4gPT5cbiAgICBob3N0bmFtZS5lbmRzV2l0aChcIm5pcC5pb1wiKSA/IFtcIjEyNy4wLjAuMVwiXSA6IFtcIjkzLjE4NC4yMTYuMzRcIl07XG4gIGxldCB0aHJld1JlYmluZCA9IGZhbHNlO1xuICB0cnkge1xuICAgIGF3YWl0IHZhbGlkYXRlZEFpRmV0Y2goXCJodHRwczovL29wZW5yb3V0ZXIuYWkvYXBpL3YxXCIsIHsgbWV0aG9kOiBcIlBPU1RcIiB9LCB7XG4gICAgICBmZXRjaGVyOiByZWJpbmRGZXRjaGVyLFxuICAgICAgcmVzb2x2ZXI6IG1peGVkUmVzb2x2ZXIsXG4gICAgfSk7XG4gIH0gY2F0Y2gge1xuICAgIHRocmV3UmViaW5kID0gdHJ1ZTtcbiAgfVxuICBhc3NlcnQodGhyZXdSZWJpbmQsIFwicmVkaXJlY3QgcGFyYSBob3N0IHF1ZSByZXNvbHZlIHBhcmEgSVAgcHJpdmFkbyBkZXZlIGxhbsOnYXJcIik7XG4gIGFzc2VydEVxdWFscyhyZWJpbmRDYWxscywgMSwgXCJvIGhvc3QgZG8gcmVkaXJlY3QgbsOjbyBwb2RlIHNlciBjaGFtYWRvXCIpO1xufSk7XG5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IHZhbGlkYXRlZEFpRmV0Y2ggcmVlc2NyZXZlIFBPU1TihpJHRVQgZSBkZXNjYXJ0YSBib2R5IGVtIDMwMy8zMDJcIiwgYXN5bmMgKCkgPT4ge1xuICBmb3IgKGNvbnN0IHN0YXR1cyBvZiBbMzAzLCAzMDJdKSB7XG4gICAgY29uc3QgaG9wczogQXJyYXk8eyBtZXRob2Q/OiBzdHJpbmc7IGJvZHk/OiB1bmtub3duOyBjb250ZW50VHlwZTogc3RyaW5nIHwgbnVsbCB9PiA9IFtdO1xuICAgIGNvbnN0IGZldGNoZXIgPSBhc3luYyAoaW5wdXQ6IHN0cmluZywgaW5pdDogUmVxdWVzdEluaXQpOiBQcm9taXNlPFJlc3BvbnNlPiA9PiB7XG4gICAgICBpZiAoaW5wdXQuZW5kc1dpdGgoXCIvdjJcIikpIHtcbiAgICAgICAgaG9wcy5wdXNoKHtcbiAgICAgICAgICBtZXRob2Q6IGluaXQubWV0aG9kLFxuICAgICAgICAgIGJvZHk6IGluaXQuYm9keSxcbiAgICAgICAgICBjb250ZW50VHlwZTogbmV3IEhlYWRlcnMoaW5pdC5oZWFkZXJzKS5nZXQoXCJjb250ZW50LXR5cGVcIiksXG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gbmV3IFJlc3BvbnNlKFwie31cIiwgeyBzdGF0dXM6IDIwMCB9KTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBuZXcgUmVzcG9uc2UobnVsbCwgeyBzdGF0dXMsIGhlYWRlcnM6IHsgbG9jYXRpb246IFwiaHR0cHM6Ly9hcGkuei5haS92MlwiIH0gfSk7XG4gICAgfTtcbiAgICBjb25zdCByZXMgPSBhd2FpdCB2YWxpZGF0ZWRBaUZldGNoKFwiaHR0cHM6Ly9hcGkuei5haS92MVwiLCB7XG4gICAgICBtZXRob2Q6IFwiUE9TVFwiLFxuICAgICAgaGVhZGVyczogeyBBdXRob3JpemF0aW9uOiBcIkJlYXJlciBrXCIsIFwiQ29udGVudC1UeXBlXCI6IFwiYXBwbGljYXRpb24vanNvblwiIH0sXG4gICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7IGE6IDEgfSksXG4gICAgfSwgeyBmZXRjaGVyLCByZXNvbHZlcjogcHVibGljUmVzb2x2ZXIgfSk7XG4gICAgYXNzZXJ0RXF1YWxzKHJlcy5zdGF0dXMsIDIwMCk7XG4gICAgYXNzZXJ0RXF1YWxzKGhvcHMubGVuZ3RoLCAxKTtcbiAgICBhc3NlcnRFcXVhbHMoaG9wc1swXS5tZXRob2QsIFwiR0VUXCIsIGBzdGF0dXMgJHtzdGF0dXN9IGRldmUgcmVlc2NyZXZlciBQT1NU4oaSR0VUYCk7XG4gICAgYXNzZXJ0RXF1YWxzKGhvcHNbMF0uYm9keSwgbnVsbCwgYHN0YXR1cyAke3N0YXR1c30gZGV2ZSBkZXNjYXJ0YXIgbyBib2R5YCk7XG4gICAgYXNzZXJ0RXF1YWxzKGhvcHNbMF0uY29udGVudFR5cGUsIG51bGwsIGBzdGF0dXMgJHtzdGF0dXN9IGRldmUgcmVtb3ZlciBjb250ZW50LXR5cGVgKTtcbiAgfVxuXG4gIC8vIDMwNyBwcmVzZXJ2YSBtw6l0b2RvIGUgYm9keSAocmVkaXJlY3Qgc2VtIHJlZXNjcml0YSkuXG4gIGNvbnN0IGhvcHMzMDc6IEFycmF5PHsgbWV0aG9kPzogc3RyaW5nOyBib2R5PzogdW5rbm93biB9PiA9IFtdO1xuICBjb25zdCBmZXRjaGVyMzA3ID0gYXN5bmMgKGlucHV0OiBzdHJpbmcsIGluaXQ6IFJlcXVlc3RJbml0KTogUHJvbWlzZTxSZXNwb25zZT4gPT4ge1xuICAgIGlmIChpbnB1dC5lbmRzV2l0aChcIi92MlwiKSkge1xuICAgICAgaG9wczMwNy5wdXNoKHsgbWV0aG9kOiBpbml0Lm1ldGhvZCwgYm9keTogaW5pdC5ib2R5IH0pO1xuICAgICAgcmV0dXJuIG5ldyBSZXNwb25zZShcInt9XCIsIHsgc3RhdHVzOiAyMDAgfSk7XG4gICAgfVxuICAgIHJldHVybiBuZXcgUmVzcG9uc2UobnVsbCwgeyBzdGF0dXM6IDMwNywgaGVhZGVyczogeyBsb2NhdGlvbjogXCJodHRwczovL2FwaS56LmFpL3YyXCIgfSB9KTtcbiAgfTtcbiAgY29uc3QgcmVzMzA3ID0gYXdhaXQgdmFsaWRhdGVkQWlGZXRjaChcImh0dHBzOi8vYXBpLnouYWkvdjFcIiwge1xuICAgIG1ldGhvZDogXCJQT1NUXCIsXG4gICAgYm9keTogXCJwYXlsb2FkXCIsXG4gIH0sIHsgZmV0Y2hlcjogZmV0Y2hlcjMwNywgcmVzb2x2ZXI6IHB1YmxpY1Jlc29sdmVyIH0pO1xuICBhc3NlcnRFcXVhbHMocmVzMzA3LnN0YXR1cywgMjAwKTtcbiAgYXNzZXJ0RXF1YWxzKGhvcHMzMDdbMF0ubWV0aG9kLCBcIlBPU1RcIik7XG4gIGFzc2VydEVxdWFscyhob3BzMzA3WzBdLmJvZHksIFwicGF5bG9hZFwiKTtcbn0pO1xuXG4vLyBBIGd1YXJkYSBkZSB0ZXh0byDDqSBvIHBvbnRvIGRlIGxpZ2HDp8OjbyBkb3MgY2hhbWFkb3JlcyAoYGFpLWdlbmVyYXRlYCxcbi8vIGBhaS1wcm94eWAsIGBhaS1wcm92aWRlcnNgKS4gRWxhIMOpIHVzYWRhIHNvemluaGEg4oCUIHNlbSBETlMg4oCUIHBvcnF1ZSBvIHBhc3NvXG4vLyBkZSByZXNvbHXDp8OjbyAoYHZhbGlkYXRlZEFpRmV0Y2hgKSBhaW5kYSBkZXBlbmRlIGRlIHByb3ZhIG5vIEVkZ2UgUnVudGltZS5cbkRlbm8udGVzdChcIklBLUVHUkVTUy0wMDE6IGFzc2VydEFpUHJvdmlkZXJFbmRwb2ludCByZWN1c2EgbWV0YWRhdGEvbG9vcGJhY2svaHR0cFwiLCAoKSA9PiB7XG4gIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgW1xuICAgIFwiaHR0cDovLzE2OS4yNTQuMTY5LjI1NC9sYXRlc3QvbWV0YS1kYXRhL1wiLFxuICAgIFwiaHR0cHM6Ly8xMjcuMC4wLjEvdjFcIixcbiAgICBcImh0dHA6Ly9hcGkuZGVlcHNlZWsuY29tL3YxL2NoYXQvY29tcGxldGlvbnNcIixcbiAgXSkge1xuICAgIGxldCB0aHJldyA9IGZhbHNlO1xuICAgIHRyeSB7XG4gICAgICBhc3NlcnRBaVByb3ZpZGVyRW5kcG9pbnQoZW5kcG9pbnQpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhyZXcgPSB0cnVlO1xuICAgIH1cbiAgICBhc3NlcnQodGhyZXcsIGBhc3NlcnRBaVByb3ZpZGVyRW5kcG9pbnQgZGV2ZXJpYSByZWN1c2FyICR7ZW5kcG9pbnR9YCk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS1FR1JFU1MtMDAxOiBhc3NlcnRBaVByb3ZpZGVyRW5kcG9pbnQgYWNlaXRhIG9zIGVuZHBvaW50cyBww7pibGljb3MgZW0gcHJvZHXDp8Ojb1wiLCAoKSA9PiB7XG4gIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgUFJPVklERVJfRU5EUE9JTlRTKSB7XG4gICAgY29uc3QgdXJsID0gYXNzZXJ0QWlQcm92aWRlckVuZHBvaW50KGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHModXJsLmhvc3RuYW1lLCBuZXcgVVJMKGVuZHBvaW50KS5ob3N0bmFtZSk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJFMDI3OiBob3N0IGZvcmEgZG8gZm9ybWF0byBwZXJtaXRpZG8gw6kgcmVjdXNhZG8gKHBlcmNlbnQtZW5jb2RpbmcsIGZ1bGwtd2lkdGgsIElQIGFicmV2aWFkbylcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IGVuZHBvaW50IG9mIFtcbiAgICAvLyBvIHBhcnNlciBXSEFUV0cgY29udmVydGUgZXN0ZXMgdHLDqnMgZW0gMTI3LjAuMC4xIOKAlCBhIGd1YXJkYSB0ZW0gZGUgdmVyIG8gdGV4dG8uXG4gICAgXCJodHRwczovLyUzMSUzMiUzNy4wLjAuMS92MVwiLFxuICAgIFwiaHR0cHM6Ly8lNGMlNGYlNDMlNDElNGMlNDglNGYlNTMlNTQvdjFcIixcbiAgICBcImh0dHBzOi8vXFx1ZmYxMVxcdWZmMTJcXHVmZjE3LjAuMC4xL3YxXCIsXG4gICAgXCJodHRwczovLzEyNy4xL3YxXCIsXG4gICAgXCJodHRwczovLzEyNy4wLjAuMTo0NDMvdjFcIixcbiAgICBcImh0dHBzOi8vbG9jYWxob3N0Li92MVwiLFxuICAgIFwiaHR0cHM6Ly9sb2NhbGhvc3QvdjFcIixcbiAgICBcImh0dHBzOi8vMTAuMC4wLjcvdjFcIixcbiAgICBcImh0dHBzOi8vMHg3Zi4xL3YxXCIsXG4gICAgXCJodHRwczpcXFxcZXZpbC5jb20vdjFcIixcbiAgICBcImh0dHBzOi8vZXZpbC5jb21cXFxcXFxcXEBhcGkub3BlbmFpLmNvbS92MVwiLFxuICAgIFwiaHR0cHM6Ly9hcGkuLm9wZW5haS5jb20vdjFcIixcbiAgICBcImh0dHBzOi8vLWFwaS5vcGVuYWkuY29tL3YxXCIsXG4gICAgXCJodHRwczovL2FwaS5vcGVuYWkuY29tIHxldmlsL3YxXCIsXG4gIF0pIHtcbiAgICBjb25zdCByZXN1bHQgPSB2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCk7XG4gICAgYXNzZXJ0RXF1YWxzKHJlc3VsdC5vaywgZmFsc2UsIGBkZXZlcmlhIHJlY3VzYXIgJHtlbmRwb2ludH1gKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIkUwMjc6IHByb3ZlZG9yZXMgcmVhaXMgY29udGludWFtIGFjZWl0b3MgKGluY2x1aW5kbyBwdW55Y29kZSBlIDo0NDMpXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBlbmRwb2ludCBvZiBbXG4gICAgLi4uUFJPVklERVJfRU5EUE9JTlRTLFxuICAgIFwiaHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCIsXG4gICAgXCJodHRwczovL2FwaS5ncm9xLmNvbS9vcGVuYWkvdjEvY2hhdC9jb21wbGV0aW9uc1wiLFxuICAgIFwiaHR0cHM6Ly9haS5nYXRld2F5LmxvdmFibGUuZGV2L3YxXCIsXG4gICAgXCJodHRwczovL29wZW4uYmlnbW9kZWwuY24vYXBpL3BhYXMvdjQvY2hhdC9jb21wbGV0aW9uc1wiLFxuICAgIFwiaHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tOjQ0My92MVwiLFxuICAgIFwiaHR0cHM6Ly94bi0tYmNoZXIta3ZhLmV4YW1wbGUuY29tL3YxXCIsXG4gICAgXCJodHRwczovL2FwaS12Mi5leGFtcGxlLmNvbS92MS92MS4wXCIsXG4gICAgXCJodHRwczovL2EuYi5jby92MT94PTFcIixcbiAgXSkge1xuICAgIGFzc2VydEVxdWFscyh2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChlbmRwb2ludCkub2ssIHRydWUsIGVuZHBvaW50KTtcbiAgfVxufSk7XG5cbi8vIOKUgOKUgCBJQS0wMTc6IHbDrW5jdWxvIGNyZWRlbmNpYWwg4oaUIGhvc3Qg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXG5cbkRlbm8udGVzdChcIklBLTAxNzogdG9kbyBzZWNyZXQgZGEgYWxsb3dsaXN0IHRlbSBob3N0IHZpbmN1bGFkbyAoZSBzw7MgZWxlcylcIiwgKCkgPT4ge1xuICBhc3NlcnRFcXVhbHMoXG4gICAgT2JqZWN0LmtleXMoQUlfUFJPVklERVJfU0VDUkVUX0hPU1RTKS5zb3J0KCksXG4gICAgWy4uLkFJX1BST1ZJREVSX1NFQ1JFVF9BTExPV0xJU1RdLnNvcnQoKSxcbiAgKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS0wMTc6IGNoYXZlIHPDsyBwYXNzYSBubyBob3N0IGRvIHByw7NwcmlvIHByb3ZlZG9yIChlbmRwb2ludHMgZGUgcHJvZHXDp8OjbylcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IFtub21lLCBlbmRwb2ludF0gb2YgW1xuICAgIFtcIkdMTV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9hcGkuei5haS9hcGkvY29kaW5nL3BhYXMvdjQvY2hhdC9jb21wbGV0aW9uc1wiXSxcbiAgICBbXCJPUEVOUk9VVEVSX0FQSV9LRVlcIiwgXCJodHRwczovL29wZW5yb3V0ZXIuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnNcIl0sXG4gICAgW1wiREVFUFNFRUtfQVBJX0tFWVwiLCBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIkxPVkFCTEVfQVBJX0tFWVwiLCBcImh0dHBzOi8vYWkuZ2F0ZXdheS5sb3ZhYmxlLmRldi92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9BUEkuT1BFTkFJLkNPTS4vdjEvY2hhdC9jb21wbGV0aW9uc1wiXSwgLy8gY2FpeGEgZSBwb250byBmaW5hbCBub3JtYWxpemFkb3NcbiAgXSkge1xuICAgIGNvbnN0IHIgPSB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXRCaW5kaW5nKG5vbWUsIGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMoci5vaywgdHJ1ZSwgYCR7bm9tZX0g4oaSICR7ZW5kcG9pbnR9YCk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJJQS0wMTc6IGNoYXZlIHBhcmEgb3V0cm8gaG9zdCwgc3ViZG9tw61uaW8sIHN1Zml4byBvdSBodHRwIMOpIHJlY3VzYWRhXCIsICgpID0+IHtcbiAgZm9yIChjb25zdCBbbm9tZSwgZW5kcG9pbnRdIG9mIFtcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8vZXZpbC5leGFtcGxlLmNvbS92MS9jaGF0L2NvbXBsZXRpb25zXCJdLFxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwiaHR0cHM6Ly9hcGkub3BlbmFpLmNvbS5ldmlsLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8veC5hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHA6Ly9hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgICBbXCJPUEVOQUlfQVBJX0tFWVwiLCBcImh0dHBzOi8vYXBpLmRlZXBzZWVrLmNvbS92MVwiXSwgLy8gaG9zdCBkZSBPVVRSTyBwcm92ZWRvclxuICAgIFtcIk9QRU5BSV9BUElfS0VZXCIsIFwibsOjbyDDqSB1cmxcIl0sXG4gICAgW1wiU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLCBcImh0dHBzOi8vYXBpLm9wZW5haS5jb20vdjFcIl0sIC8vIGZvcmEgZGEgYWxsb3dsaXN0XG4gICAgW1wiXCIsIFwiaHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MVwiXSxcbiAgXSkge1xuICAgIGNvbnN0IHIgPSB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXRCaW5kaW5nKG5vbWUsIGVuZHBvaW50KTtcbiAgICBhc3NlcnRFcXVhbHMoci5vaywgZmFsc2UsIGAke25vbWV9IOKGkiAke2VuZHBvaW50fWApO1xuICAgIGlmICghci5vaykgYXNzZXJ0KCFyLnJlYXNvbi5pbmNsdWRlcyhlbmRwb2ludCksIFwibyBtb3Rpdm8gbsOjbyBwb2RlIHJlcGV0aXIgYSBVUkxcIik7XG4gIH1cbn0pO1xuIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiJBQUFBLFNBQVMsTUFBTSxFQUFFLFlBQVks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
// denoCacheMetadata=12996847967476971359,16399833782214719599