/**
 * Política de egress dos provedores de IA configuráveis (IA-EGRESS-001).
 *
 * O endpoint (`api_endpoint`) e o nome do secret (`api_key_secret_name`) de
 * `ai_providers` são configuráveis pelo painel administrativo e, antes deste
 * módulo, eram usados crus:
 *   - `ai-providers.ts` fazia `fetch(params.endpoint)` sem validar destino,
 *     permitindo SSRF (loopback, link-local/metadata, IP privado, porta não
 *     padrão, redirect) e enviando o cabeçalho `Authorization` para esse alvo;
 *   - `ai-generate.ts`/`ai-proxy` faziam `Deno.env.get(secretName)` com o nome
 *     vindo do banco, permitindo selecionar um secret de INFRAESTRUTURA
 *     (ex.: `SUPABASE_SERVICE_ROLE_KEY`) como credencial de provedor e
 *     exfiltrá-lo para um endpoint controlado.
 *
 * Este módulo fornece:
 *   1. `validateAiProviderEndpoint` — valida o destino ANTES de qualquer fetch
 *      (texto da URL: https, sem credencial, sem IP literal, sem porta não padrão);
 *   2. `validateAiProviderEndpointResolved` — além do texto, RESOLVE o DNS do
 *      hostname (A + AAAA) e recusa quando QUALQUER endereço resolvido é
 *      privado/loopback/link-local/metadata, ou quando a resolução falha/vem
 *      vazia (fail-closed). É o que fecha o buraco de hostnames que apontam para
 *      IP privado (ex.: `127.0.0.1.nip.io`), invisível para o texto da URL;
 *   3. `validateAiProviderSecretName` — ALLOWLIST explícita de credenciais de
 *      provedor: só nomes conhecidos de chave de provedor passam. Qualquer outro
 *      secret (de infraestrutura ou não enumerado) é recusado;
 *   4. `validatedAiFetch` — fetch com `redirect: "manual"` que resolve e valida
 *      o DNS em CADA requisição e em CADA redirect, e FIXA (pin) o conjunto de
 *      endereços por requisição: uma segunda resolução que devolva endereço
 *      bloqueado ou um conjunto diferente é recusada antes do envio
 *      (proteção contra DNS rebinding — o host não pode "trocar de endereço" no
 *      meio da requisição). Redirect para OUTRA origem (protocolo+host+porta) é
 *      recusado: refazer o `init` em outro host repassaria `Authorization`/
 *      `x-api-key`, coisa que o fetch padrão impede removendo `Authorization` em
 *      redirect cross-origin. Em 303 (ou 301/302 vindo de POST) o método vira GET
 *      e o body é descartado, como manda a especificação.
 *
 * Fail-closed: o que não casar com as regras é rejeitado — inclusive erro de
 * resolução, ausência de registro e host que mude de endereço na requisição.
 */ import { isBlockedIpAddress } from "./ssrf.ts";
/** Teto de caracteres de uma URL de endpoint (mesma família do media-egress). */ const MAX_ENDPOINT_CHARS = 4096;
/** Porta explícita permitida: nenhuma (padrão do https = 443) ou a própria 443. */ const ALLOWED_EXPLICIT_PORTS = new Set([
  "",
  "443"
]);
/** Sufixos de hostname que nunca são destino externo válido de provedor. */ const BLOCKED_HOSTNAME_SUFFIXES = [
  "localhost",
  "local",
  "internal",
  "lan",
  "home",
  "corp",
  "intranet"
];
/**
 * Formato permitido do host (E027): lista POSITIVA de rótulos DNS em ASCII
 * minúsculo separados por ponto. `xn--` (punycode) continua válido porque é
 * ASCII; `%`, dígitos full-width e rótulo vazio ficam de fora.
 *
 * A mesma regra está em `public.ai_provider_endpoint_is_safe`
 * (migration `20261223150000_x360_endpoint_host_formato_permitido.sql`).
 */ const HOST_FORMAT = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
/**
 * ALLOWLIST de credenciais de provedor (IA-EGRESS-001).
 *
 * Só estes nomes de secret podem ser lidos do ambiente como chave de provedor de
 * IA. É uma lista POSITIVA: o que não está aqui é recusado, inclusive secrets de
 * infraestrutura que ninguém lembrou de enumerar (`GITHUB_TOKEN`,
 * `TYPES_SYNC_PR_TOKEN`, `EXTERNAL_SUPABASE_SERVICE_ROLE_KEY`...) — uma lista
 * negativa sempre deixaria um buraco para o próximo secret criado.
 *
 * Provedor novo ⇒ acrescente aqui o nome da chave, o host dele em
 * `AI_PROVIDER_SECRET_HOSTS` (e no CHECK da migration
 * `*_ai_providers_endpoint_secret_binding.sql`).
 */ export const AI_PROVIDER_SECRET_ALLOWLIST = [
  "DEEPSEEK_API_KEY",
  "GLM_API_KEY",
  "GROQ_API_KEY",
  "LOVABLE_API_KEY",
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY"
];
/**
 * Vínculo credencial ↔ destino (IA-017).
 *
 * Estar na allowlist não basta: a chave de um provedor só pode sair para o host
 * DESSE provedor. Sem o vínculo, `OPENAI_API_KEY` iria para qualquer
 * `api_endpoint` público cadastrado no painel (inclusive um `custom_webhook`).
 * Comparação por hostname EXATO — sem subdomínio nem sufixo, para que
 * `api.openai.com.exemplo.com` não passe. Nome sem entrada aqui = recusa.
 */ export const AI_PROVIDER_SECRET_HOSTS = {
  DEEPSEEK_API_KEY: [
    "api.deepseek.com"
  ],
  GLM_API_KEY: [
    "api.z.ai",
    "open.bigmodel.cn"
  ],
  GROQ_API_KEY: [
    "api.groq.com"
  ],
  LOVABLE_API_KEY: [
    "ai.gateway.lovable.dev"
  ],
  OPENAI_API_KEY: [
    "api.openai.com"
  ],
  OPENROUTER_API_KEY: [
    "openrouter.ai"
  ]
};
/**
 * Guarda de egress usada ANTES do `fetch` pelos chamadores de provedor.
 *
 * Texto apenas (sem DNS): é o mesmo nível de verificação que `media-egress`
 * usa em produção, e não depende de `Deno.resolveDns` — API INSTÁVEL do Deno
 * que o Supabase Edge Runtime não expõe por flag, onde a checagem por DNS
 * falharia em toda chamada e derrubaria a IA inteira (fail-closed).
 * A validação por DNS resolvido (`validatedAiFetch`) fica pronta no módulo e
 * entra quando houver prova de `Deno.resolveDns` no runtime.
 */ export function assertAiProviderEndpoint(raw) {
  const result = validateAiProviderEndpoint(raw);
  if (!result.ok) {
    throw new Error(`Endpoint de provedor de IA inválido: ${result.reason}`);
  }
  return result.url;
}
/** Literal de IP (IPv4 ou IPv6) — endpoint de provedor deve ser nome DNS, não IP. */ function isIpLiteral(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(":");
}
/**
 * Valida o endpoint de um provedor de IA. Só passa HTTPS público, sem
 * credencial embutida, sem IP (privado ou literal), sem porta não padrão e sem
 * hostname interno/localhost. Devolve a URL normalizada ou o motivo da recusa.
 *
 * Só o TEXTO da URL é olhado aqui. Use `validateAiProviderEndpointResolved`
 * antes de uma requisição real — é ela que resolve o DNS.
 */ export function validateAiProviderEndpoint(raw) {
  if (typeof raw !== "string") {
    return {
      ok: false,
      reason: "endpoint não é texto"
    };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      reason: "endpoint vazio"
    };
  }
  if (trimmed.length > MAX_ENDPOINT_CHARS) {
    return {
      ok: false,
      reason: "endpoint excede o tamanho máximo"
    };
  }
  // Barra invertida não é parte de URL válida e alguns parsers a tratam como `/`
  // (`https:/\evil.com` viraria autoridade dupla).
  if (trimmed.includes("\\")) {
    return {
      ok: false,
      reason: "endpoint contém barra invertida"
    };
  }
  if (!trimmed.startsWith("https://")) {
    return {
      ok: false,
      reason: "endpoint precisa ser https"
    };
  }
  // Autoridade CRUA (o que o painel digitou), antes de qualquer normalização:
  // o parser WHATWG converte `%31%32%37.0.0.1` e dígitos full-width em IP, então
  // a lista positiva tem de ser aplicada no texto, não no `url.hostname`.
  const autoridadeCrua = trimmed.slice("https://".length).split(/[/?#]/, 1)[0] ?? "";
  const hostCru = autoridadeCrua.replace(/:\d+$/, "");
  if (!HOST_FORMAT.test(hostCru)) {
    return {
      ok: false,
      reason: "endpoint usa host fora do formato permitido"
    };
  }
  let url;
  try {
    url = new URL(trimmed);
  } catch  {
    return {
      ok: false,
      reason: "endpoint não é uma URL válida"
    };
  }
  // `https://` já foi exigido no texto cru; o parser pode ter lido outra coisa
  // (ex.: `https:/\host`), então a checagem continua aqui como defesa em profundidade.
  if (url.protocol !== "https:") {
    return {
      ok: false,
      reason: "endpoint precisa ser https"
    };
  }
  // Teste na autoridade crua (o `URL` move userinfo para fora de `host`): pega
  // `user:pass@` e também `user@`. Não é comparação de credencial, e sim recusa
  // de credencial embutida — daí não usar `username`/`password` do objeto.
  const autoridade = url.href.slice(url.protocol.length + 2).split(/[/?#]/, 1)[0];
  if (autoridade.includes("@")) {
    return {
      ok: false,
      reason: "endpoint não pode conter credencial embutida"
    };
  }
  if (!ALLOWED_EXPLICIT_PORTS.has(url.port)) {
    return {
      ok: false,
      reason: "endpoint usa porta não permitida"
    };
  }
  const hostname = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (hostname.length === 0) {
    return {
      ok: false,
      reason: "endpoint sem hostname"
    };
  }
  if (isBlockedIpAddress(hostname) || isIpLiteral(hostname)) {
    return {
      ok: false,
      reason: "endpoint aponta para IP privado/literal"
    };
  }
  if (!hostname.includes(".")) {
    return {
      ok: false,
      reason: "endpoint usa hostname sem domínio público"
    };
  }
  for (const suffix of BLOCKED_HOSTNAME_SUFFIXES){
    if (hostname === suffix || hostname.endsWith(`.${suffix}`)) {
      return {
        ok: false,
        reason: "endpoint aponta para hostname interno"
      };
    }
  }
  return {
    ok: true,
    url
  };
}
/**
 * Valida o nome do secret de provedor contra a ALLOWLIST de credenciais.
 *
 * Um nome vazio/ausente é recusa — o chamador decide o que fazer com "não há
 * secret" antes de chamar esta função. Nome fora da allowlist (secret de
 * infraestrutura ou qualquer outro) é recusa.
 */ export function validateAiProviderSecretName(raw) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return {
      ok: false,
      reason: "nome de secret ausente"
    };
  }
  const value = raw.trim();
  if (!AI_PROVIDER_SECRET_ALLOWLIST.includes(value)) {
    return {
      ok: false,
      reason: "nome de secret fora da allowlist de credenciais de provedor"
    };
  }
  return {
    ok: true,
    value
  };
}
/**
 * Valida o nome do secret E o vínculo dele com o destino (IA-017): o nome tem de
 * estar na allowlist e o hostname do endpoint (https) tem de ser um dos hosts
 * desse secret em `AI_PROVIDER_SECRET_HOSTS`. Fail-closed: endpoint inválido,
 * nome sem hosts mapeados ou host diferente é recusa. O motivo nunca traz o
 * valor da chave nem a URL.
 */ export function validateAiProviderSecretBinding(secretName, endpoint) {
  const name = validateAiProviderSecretName(secretName);
  if (!name.ok) return name;
  const hosts = Object.prototype.hasOwnProperty.call(AI_PROVIDER_SECRET_HOSTS, name.value) ? AI_PROVIDER_SECRET_HOSTS[name.value] : undefined;
  if (!hosts || hosts.length === 0) {
    return {
      ok: false,
      reason: "secret sem destino permitido cadastrado"
    };
  }
  let url;
  try {
    url = new URL(typeof endpoint === "string" ? endpoint.trim() : "");
  } catch  {
    return {
      ok: false,
      reason: "endpoint não é uma URL válida"
    };
  }
  if (url.protocol !== "https:") {
    return {
      ok: false,
      reason: "endpoint precisa ser https"
    };
  }
  const hostname = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!hosts.includes(hostname)) {
    return {
      ok: false,
      reason: "secret não pode ser enviado a este host"
    };
  }
  return name;
}
/**
 * IA-016 — resolver de CONTRATO. O CI roda `deno test --allow-net=127.0.0.1`, sem
 * resolução DNS pública; contratos que exercitam o handler REAL com `fetch`
 * dublado fixam a resolução do endpoint do provedor por aqui, senão o egress
 * validado recusa antes de chegar ao dublê. A POLÍTICA de egress não muda (o
 * endereço devolvido continua passando por `isBlockedIpAddress`); só a consulta
 * DNS deixa de depender da rede do CI. `null` restaura o resolver de produção.
 */ let resolverDeContrato = null;
/** Injeção exclusiva de contrato; em produção ninguém chama (default `null`). */ export function setAiHostResolverForContracts(resolver) {
  resolverDeContrato = resolver;
}
/**
 * Resolver padrão de produção: A + AAAA via `Deno.resolveDns`. Falha de uma
 * família não derruba a outra; se NENHUMA responder, lança (e a chamada é
 * recusada — fail-closed). Uma resposta vazia não é "sem DNS": é recusa.
 *
 * Nas tarefas de teste/CI o resolver é injetado pelo parâmetro (`options.resolver`)
 * ou por `setAiHostResolverForContracts` quando o handler é chamado de fora.
 */ export const denoAiHostResolver = async (hostname)=>{
  if (resolverDeContrato !== null) return await resolverDeContrato(hostname);
  const addresses = [];
  let answered = false;
  try {
    const ipv4 = await Deno.resolveDns(hostname, "A");
    if (ipv4.length > 0) answered = true;
    addresses.push(...ipv4);
  } catch  {
  // família sem registros: só é falha se nenhuma família responder
  }
  try {
    const ipv6 = await Deno.resolveDns(hostname, "AAAA");
    if (ipv6.length > 0) answered = true;
    addresses.push(...ipv6);
  } catch  {
  // idem
  }
  if (!answered) {
    throw new Error("DNS sem resposta para o hostname");
  }
  return addresses;
};
/** Chave canônica de um conjunto de endereços (ordem não importa, caixa não importa). */ function canonicalAddressSet(addresses) {
  return addresses.map((address)=>String(address).trim().toLowerCase()).sort().join(",");
}
/**
 * Valida o endpoint TEXTO e resolve o DNS do hostname, recusando quando
 * qualquer endereço resolvido é privado/loopback/link-local/metadata ou quando a
 * resolução falha/vem vazia. Devolve a URL e os endereços validados.
 */ export async function validateAiProviderEndpointResolved(raw, resolver = denoAiHostResolver) {
  const text = validateAiProviderEndpoint(raw);
  if (!text.ok) {
    return {
      ok: false,
      reason: text.reason
    };
  }
  const hostname = text.url.hostname.toLowerCase();
  let addresses;
  try {
    addresses = await resolver(hostname);
  } catch  {
    return {
      ok: false,
      reason: "não foi possível resolver o DNS do endpoint"
    };
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return {
      ok: false,
      reason: "endpoint não resolve para nenhum endereço"
    };
  }
  for (const address of addresses){
    if (typeof address !== "string" || address.trim() === "" || isBlockedIpAddress(address)) {
      return {
        ok: false,
        reason: "hostname do endpoint resolve para endereço não público"
      };
    }
  }
  return {
    ok: true,
    url: text.url,
    addresses: [
      ...addresses
    ]
  };
}
const REDIRECT_STATUSES = new Set([
  301,
  302,
  303,
  307,
  308
]);
/**
 * Fetch com política de egress: valida o endpoint ANTES da primeira requisição
 * (antes de enviar qualquer cabeçalho), resolve/valida o DNS do host e revalida
 * CADA redirect (`redirect: "manual"`). Destino privado — inclusive hostname que
 * RESOLVE para IP privado — ou fora da política é bloqueado com `throw`: nunca
 * chega a enviar o cabeçalho `Authorization`.
 *
 * Proteção contra DNS rebinding: o conjunto de endereços do host é resolvido em
 * cada requisição/redirect e FIXADO (pin) por requisição. Antes do primeiro
 * envio a resolução é refeita e precisa bater com a primeira (host que alterna
 * respostas ou que devolve endereço privado na segunda consulta é bloqueado); em
 * cada novo envio ao mesmo host o conjunto tem de continuar idêntico. Assim o
 * host não consegue "trocar de endereço" entre a checagem e o uso.
 *
 * Redirect para outra origem (protocolo+host+porta diferentes) é recusado: como
 * reenviamos o `init` inteiro em cada salto, seguir cross-origin mandaria
 * `Authorization`/`x-api-key` para um host sem vínculo com o provedor — pior que
 * o fetch padrão, que remove `Authorization` nesse caso. Em 303, ou em 301/302 de
 * um POST, o método vira GET e o body é descartado (semântica do redirect),
 * nunca reenviando body a um destino que pediu GET.
 */ export async function validatedAiFetch(rawEndpoint, init, options = {}) {
  const fetcher = options.fetcher ?? ((input, reqInit)=>fetch(input, reqInit));
  const resolver = options.resolver ?? denoAiHostResolver;
  const maxRedirects = options.maxRedirects ?? 5;
  /** Endereços validados por hostname, fixados nesta requisição (anti-rebinding). */ const pinnedByHost = new Map();
  /**
   * Resolve + valida o host do alvo e confere a fixação. Na primeira vez,
   * reconfere a resolução imediatamente antes do envio: duas consultas seguidas
   * que discordem (ou que tragam endereço bloqueado) derrubam a requisição.
   */ const resolvePinned = async (target)=>{
    const hostname = target.hostname.toLowerCase();
    const first = await validateAiProviderEndpointResolved(target.toString(), resolver);
    if (!first.ok) {
      throw new Error(`Endpoint de provedor de IA inválido: ${first.reason}`);
    }
    const canonical = canonicalAddressSet(first.addresses);
    const pinned = pinnedByHost.get(hostname);
    if (pinned === undefined) {
      const second = await validateAiProviderEndpointResolved(target.toString(), resolver);
      if (!second.ok) {
        throw new Error(`Endpoint de provedor de IA inválido: ${second.reason}`);
      }
      if (canonicalAddressSet(second.addresses) !== canonical) {
        throw new Error("DNS do provedor de IA mudou durante a validação (possível DNS rebinding)");
      }
      pinnedByHost.set(hostname, canonical);
      return;
    }
    if (canonical !== pinned) {
      throw new Error("DNS do provedor de IA mudou durante a requisição (possível DNS rebinding)");
    }
  };
  let nextUrl = rawEndpoint;
  let hopInit = {
    ...init,
    redirect: "manual"
  };
  for(let hop = 0;; hop++){
    let targetUrl;
    try {
      targetUrl = new URL(nextUrl);
    } catch  {
      throw new Error("Endpoint de provedor de IA inválido: endpoint não é uma URL válida");
    }
    await resolvePinned(targetUrl);
    let response;
    try {
      response = await fetcher(targetUrl.toString(), hopInit);
    } catch (err) {
      throw err instanceof Error ? err : new Error(String(err));
    }
    if (!REDIRECT_STATUSES.has(response.status)) {
      return response;
    }
    const location = response.headers.get("location");
    await response.body?.cancel().catch(()=>{});
    if (!location || hop >= maxRedirects) {
      throw new Error("Redirect de provedor de IA sem destino válido ou em excesso");
    }
    let redirectUrl;
    try {
      redirectUrl = new URL(location, targetUrl);
    } catch  {
      throw new Error("Redirect de provedor de IA para destino inválido");
    }
    const next = await validateAiProviderEndpointResolved(redirectUrl.toString(), resolver);
    if (!next.ok) {
      throw new Error(`Redirect de provedor de IA bloqueado: ${next.reason}`);
    }
    if (next.url.origin !== targetUrl.origin) {
      throw new Error("Redirect de provedor de IA para outra origem bloqueado");
    }
    // Semântica de redirect: 303 sempre vira GET (fora GET/HEAD); 301/302 de um
    // POST também. O body e os cabeçalhos de conteúdo morrem com o método.
    const method = (hopInit.method ?? "GET").toUpperCase();
    if (response.status === 303 && method !== "GET" && method !== "HEAD" || (response.status === 301 || response.status === 302) && method === "POST") {
      const headers = new Headers(hopInit.headers);
      headers.delete("content-type");
      headers.delete("content-length");
      hopInit = {
        ...hopInit,
        method: "GET",
        body: null,
        headers
      };
    }
    nextUrl = next.url.toString();
  }
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDI3LWFpLWVuZHBvaW50L3N1cGFiYXNlL2Z1bmN0aW9ucy9fc2hhcmVkL2FpLXByb3ZpZGVyLWVncmVzcy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFBvbMOtdGljYSBkZSBlZ3Jlc3MgZG9zIHByb3ZlZG9yZXMgZGUgSUEgY29uZmlndXLDoXZlaXMgKElBLUVHUkVTUy0wMDEpLlxuICpcbiAqIE8gZW5kcG9pbnQgKGBhcGlfZW5kcG9pbnRgKSBlIG8gbm9tZSBkbyBzZWNyZXQgKGBhcGlfa2V5X3NlY3JldF9uYW1lYCkgZGVcbiAqIGBhaV9wcm92aWRlcnNgIHPDo28gY29uZmlndXLDoXZlaXMgcGVsbyBwYWluZWwgYWRtaW5pc3RyYXRpdm8gZSwgYW50ZXMgZGVzdGVcbiAqIG3Ds2R1bG8sIGVyYW0gdXNhZG9zIGNydXM6XG4gKiAgIC0gYGFpLXByb3ZpZGVycy50c2AgZmF6aWEgYGZldGNoKHBhcmFtcy5lbmRwb2ludClgIHNlbSB2YWxpZGFyIGRlc3Rpbm8sXG4gKiAgICAgcGVybWl0aW5kbyBTU1JGIChsb29wYmFjaywgbGluay1sb2NhbC9tZXRhZGF0YSwgSVAgcHJpdmFkbywgcG9ydGEgbsOjb1xuICogICAgIHBhZHLDo28sIHJlZGlyZWN0KSBlIGVudmlhbmRvIG8gY2FiZcOnYWxobyBgQXV0aG9yaXphdGlvbmAgcGFyYSBlc3NlIGFsdm87XG4gKiAgIC0gYGFpLWdlbmVyYXRlLnRzYC9gYWktcHJveHlgIGZhemlhbSBgRGVuby5lbnYuZ2V0KHNlY3JldE5hbWUpYCBjb20gbyBub21lXG4gKiAgICAgdmluZG8gZG8gYmFuY28sIHBlcm1pdGluZG8gc2VsZWNpb25hciB1bSBzZWNyZXQgZGUgSU5GUkFFU1RSVVRVUkFcbiAqICAgICAoZXguOiBgU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWWApIGNvbW8gY3JlZGVuY2lhbCBkZSBwcm92ZWRvciBlXG4gKiAgICAgZXhmaWx0csOhLWxvIHBhcmEgdW0gZW5kcG9pbnQgY29udHJvbGFkby5cbiAqXG4gKiBFc3RlIG3Ds2R1bG8gZm9ybmVjZTpcbiAqICAgMS4gYHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50YCDigJQgdmFsaWRhIG8gZGVzdGlubyBBTlRFUyBkZSBxdWFscXVlciBmZXRjaFxuICogICAgICAodGV4dG8gZGEgVVJMOiBodHRwcywgc2VtIGNyZWRlbmNpYWwsIHNlbSBJUCBsaXRlcmFsLCBzZW0gcG9ydGEgbsOjbyBwYWRyw6NvKTtcbiAqICAgMi4gYHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWRgIOKAlCBhbMOpbSBkbyB0ZXh0bywgUkVTT0xWRSBvIEROUyBkb1xuICogICAgICBob3N0bmFtZSAoQSArIEFBQUEpIGUgcmVjdXNhIHF1YW5kbyBRVUFMUVVFUiBlbmRlcmXDp28gcmVzb2x2aWRvIMOpXG4gKiAgICAgIHByaXZhZG8vbG9vcGJhY2svbGluay1sb2NhbC9tZXRhZGF0YSwgb3UgcXVhbmRvIGEgcmVzb2x1w6fDo28gZmFsaGEvdmVtXG4gKiAgICAgIHZhemlhIChmYWlsLWNsb3NlZCkuIMOJIG8gcXVlIGZlY2hhIG8gYnVyYWNvIGRlIGhvc3RuYW1lcyBxdWUgYXBvbnRhbSBwYXJhXG4gKiAgICAgIElQIHByaXZhZG8gKGV4LjogYDEyNy4wLjAuMS5uaXAuaW9gKSwgaW52aXPDrXZlbCBwYXJhIG8gdGV4dG8gZGEgVVJMO1xuICogICAzLiBgdmFsaWRhdGVBaVByb3ZpZGVyU2VjcmV0TmFtZWAg4oCUIEFMTE9XTElTVCBleHBsw61jaXRhIGRlIGNyZWRlbmNpYWlzIGRlXG4gKiAgICAgIHByb3ZlZG9yOiBzw7Mgbm9tZXMgY29uaGVjaWRvcyBkZSBjaGF2ZSBkZSBwcm92ZWRvciBwYXNzYW0uIFF1YWxxdWVyIG91dHJvXG4gKiAgICAgIHNlY3JldCAoZGUgaW5mcmFlc3RydXR1cmEgb3UgbsOjbyBlbnVtZXJhZG8pIMOpIHJlY3VzYWRvO1xuICogICA0LiBgdmFsaWRhdGVkQWlGZXRjaGAg4oCUIGZldGNoIGNvbSBgcmVkaXJlY3Q6IFwibWFudWFsXCJgIHF1ZSByZXNvbHZlIGUgdmFsaWRhXG4gKiAgICAgIG8gRE5TIGVtIENBREEgcmVxdWlzacOnw6NvIGUgZW0gQ0FEQSByZWRpcmVjdCwgZSBGSVhBIChwaW4pIG8gY29uanVudG8gZGVcbiAqICAgICAgZW5kZXJlw6dvcyBwb3IgcmVxdWlzacOnw6NvOiB1bWEgc2VndW5kYSByZXNvbHXDp8OjbyBxdWUgZGV2b2x2YSBlbmRlcmXDp29cbiAqICAgICAgYmxvcXVlYWRvIG91IHVtIGNvbmp1bnRvIGRpZmVyZW50ZSDDqSByZWN1c2FkYSBhbnRlcyBkbyBlbnZpb1xuICogICAgICAocHJvdGXDp8OjbyBjb250cmEgRE5TIHJlYmluZGluZyDigJQgbyBob3N0IG7Do28gcG9kZSBcInRyb2NhciBkZSBlbmRlcmXDp29cIiBub1xuICogICAgICBtZWlvIGRhIHJlcXVpc2nDp8OjbykuIFJlZGlyZWN0IHBhcmEgT1VUUkEgb3JpZ2VtIChwcm90b2NvbG8raG9zdCtwb3J0YSkgw6lcbiAqICAgICAgcmVjdXNhZG86IHJlZmF6ZXIgbyBgaW5pdGAgZW0gb3V0cm8gaG9zdCByZXBhc3NhcmlhIGBBdXRob3JpemF0aW9uYC9cbiAqICAgICAgYHgtYXBpLWtleWAsIGNvaXNhIHF1ZSBvIGZldGNoIHBhZHLDo28gaW1wZWRlIHJlbW92ZW5kbyBgQXV0aG9yaXphdGlvbmAgZW1cbiAqICAgICAgcmVkaXJlY3QgY3Jvc3Mtb3JpZ2luLiBFbSAzMDMgKG91IDMwMS8zMDIgdmluZG8gZGUgUE9TVCkgbyBtw6l0b2RvIHZpcmEgR0VUXG4gKiAgICAgIGUgbyBib2R5IMOpIGRlc2NhcnRhZG8sIGNvbW8gbWFuZGEgYSBlc3BlY2lmaWNhw6fDo28uXG4gKlxuICogRmFpbC1jbG9zZWQ6IG8gcXVlIG7Do28gY2FzYXIgY29tIGFzIHJlZ3JhcyDDqSByZWplaXRhZG8g4oCUIGluY2x1c2l2ZSBlcnJvIGRlXG4gKiByZXNvbHXDp8OjbywgYXVzw6puY2lhIGRlIHJlZ2lzdHJvIGUgaG9zdCBxdWUgbXVkZSBkZSBlbmRlcmXDp28gbmEgcmVxdWlzacOnw6NvLlxuICovXG5cbmltcG9ydCB7IGlzQmxvY2tlZElwQWRkcmVzcyB9IGZyb20gXCIuL3NzcmYudHNcIjtcblxuLyoqIFRldG8gZGUgY2FyYWN0ZXJlcyBkZSB1bWEgVVJMIGRlIGVuZHBvaW50IChtZXNtYSBmYW3DrWxpYSBkbyBtZWRpYS1lZ3Jlc3MpLiAqL1xuY29uc3QgTUFYX0VORFBPSU5UX0NIQVJTID0gNDA5NjtcblxuLyoqIFBvcnRhIGV4cGzDrWNpdGEgcGVybWl0aWRhOiBuZW5odW1hIChwYWRyw6NvIGRvIGh0dHBzID0gNDQzKSBvdSBhIHByw7NwcmlhIDQ0My4gKi9cbmNvbnN0IEFMTE9XRURfRVhQTElDSVRfUE9SVFMgPSBuZXcgU2V0KFtcIlwiLCBcIjQ0M1wiXSk7XG5cbi8qKiBTdWZpeG9zIGRlIGhvc3RuYW1lIHF1ZSBudW5jYSBzw6NvIGRlc3Rpbm8gZXh0ZXJubyB2w6FsaWRvIGRlIHByb3ZlZG9yLiAqL1xuY29uc3QgQkxPQ0tFRF9IT1NUTkFNRV9TVUZGSVhFUyA9IFtcbiAgXCJsb2NhbGhvc3RcIixcbiAgXCJsb2NhbFwiLFxuICBcImludGVybmFsXCIsXG4gIFwibGFuXCIsXG4gIFwiaG9tZVwiLFxuICBcImNvcnBcIixcbiAgXCJpbnRyYW5ldFwiLFxuXSBhcyBjb25zdDtcblxuLyoqXG4gKiBGb3JtYXRvIHBlcm1pdGlkbyBkbyBob3N0IChFMDI3KTogbGlzdGEgUE9TSVRJVkEgZGUgcsOzdHVsb3MgRE5TIGVtIEFTQ0lJXG4gKiBtaW7DunNjdWxvIHNlcGFyYWRvcyBwb3IgcG9udG8uIGB4bi0tYCAocHVueWNvZGUpIGNvbnRpbnVhIHbDoWxpZG8gcG9ycXVlIMOpXG4gKiBBU0NJSTsgYCVgLCBkw61naXRvcyBmdWxsLXdpZHRoIGUgcsOzdHVsbyB2YXppbyBmaWNhbSBkZSBmb3JhLlxuICpcbiAqIEEgbWVzbWEgcmVncmEgZXN0w6EgZW0gYHB1YmxpYy5haV9wcm92aWRlcl9lbmRwb2ludF9pc19zYWZlYFxuICogKG1pZ3JhdGlvbiBgMjAyNjEyMjMxNTAwMDBfeDM2MF9lbmRwb2ludF9ob3N0X2Zvcm1hdG9fcGVybWl0aWRvLnNxbGApLlxuICovXG5jb25zdCBIT1NUX0ZPUk1BVCA9IC9eW2EtejAtOV0oPzpbYS16MC05LV0qW2EtejAtOV0pPyg/OlxcLlthLXowLTldKD86W2EtejAtOS1dKlthLXowLTldKT8pKyQvO1xuXG4vKipcbiAqIEFMTE9XTElTVCBkZSBjcmVkZW5jaWFpcyBkZSBwcm92ZWRvciAoSUEtRUdSRVNTLTAwMSkuXG4gKlxuICogU8OzIGVzdGVzIG5vbWVzIGRlIHNlY3JldCBwb2RlbSBzZXIgbGlkb3MgZG8gYW1iaWVudGUgY29tbyBjaGF2ZSBkZSBwcm92ZWRvciBkZVxuICogSUEuIMOJIHVtYSBsaXN0YSBQT1NJVElWQTogbyBxdWUgbsOjbyBlc3TDoSBhcXVpIMOpIHJlY3VzYWRvLCBpbmNsdXNpdmUgc2VjcmV0cyBkZVxuICogaW5mcmFlc3RydXR1cmEgcXVlIG5pbmd1w6ltIGxlbWJyb3UgZGUgZW51bWVyYXIgKGBHSVRIVUJfVE9LRU5gLFxuICogYFRZUEVTX1NZTkNfUFJfVE9LRU5gLCBgRVhURVJOQUxfU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWWAuLi4pIOKAlCB1bWEgbGlzdGFcbiAqIG5lZ2F0aXZhIHNlbXByZSBkZWl4YXJpYSB1bSBidXJhY28gcGFyYSBvIHByw7N4aW1vIHNlY3JldCBjcmlhZG8uXG4gKlxuICogUHJvdmVkb3Igbm92byDih5IgYWNyZXNjZW50ZSBhcXVpIG8gbm9tZSBkYSBjaGF2ZSwgbyBob3N0IGRlbGUgZW1cbiAqIGBBSV9QUk9WSURFUl9TRUNSRVRfSE9TVFNgIChlIG5vIENIRUNLIGRhIG1pZ3JhdGlvblxuICogYCpfYWlfcHJvdmlkZXJzX2VuZHBvaW50X3NlY3JldF9iaW5kaW5nLnNxbGApLlxuICovXG5leHBvcnQgY29uc3QgQUlfUFJPVklERVJfU0VDUkVUX0FMTE9XTElTVDogcmVhZG9ubHkgc3RyaW5nW10gPSBbXG4gIFwiREVFUFNFRUtfQVBJX0tFWVwiLFxuICBcIkdMTV9BUElfS0VZXCIsXG4gIFwiR1JPUV9BUElfS0VZXCIsXG4gIFwiTE9WQUJMRV9BUElfS0VZXCIsXG4gIFwiT1BFTkFJX0FQSV9LRVlcIixcbiAgXCJPUEVOUk9VVEVSX0FQSV9LRVlcIixcbl07XG5cbi8qKlxuICogVsOtbmN1bG8gY3JlZGVuY2lhbCDihpQgZGVzdGlubyAoSUEtMDE3KS5cbiAqXG4gKiBFc3RhciBuYSBhbGxvd2xpc3QgbsOjbyBiYXN0YTogYSBjaGF2ZSBkZSB1bSBwcm92ZWRvciBzw7MgcG9kZSBzYWlyIHBhcmEgbyBob3N0XG4gKiBERVNTRSBwcm92ZWRvci4gU2VtIG8gdsOtbmN1bG8sIGBPUEVOQUlfQVBJX0tFWWAgaXJpYSBwYXJhIHF1YWxxdWVyXG4gKiBgYXBpX2VuZHBvaW50YCBww7pibGljbyBjYWRhc3RyYWRvIG5vIHBhaW5lbCAoaW5jbHVzaXZlIHVtIGBjdXN0b21fd2ViaG9va2ApLlxuICogQ29tcGFyYcOnw6NvIHBvciBob3N0bmFtZSBFWEFUTyDigJQgc2VtIHN1YmRvbcOtbmlvIG5lbSBzdWZpeG8sIHBhcmEgcXVlXG4gKiBgYXBpLm9wZW5haS5jb20uZXhlbXBsby5jb21gIG7Do28gcGFzc2UuIE5vbWUgc2VtIGVudHJhZGEgYXF1aSA9IHJlY3VzYS5cbiAqL1xuZXhwb3J0IGNvbnN0IEFJX1BST1ZJREVSX1NFQ1JFVF9IT1NUUzogUmVhZG9ubHk8UmVjb3JkPHN0cmluZywgcmVhZG9ubHkgc3RyaW5nW10+PiA9IHtcbiAgREVFUFNFRUtfQVBJX0tFWTogW1wiYXBpLmRlZXBzZWVrLmNvbVwiXSxcbiAgR0xNX0FQSV9LRVk6IFtcImFwaS56LmFpXCIsIFwib3Blbi5iaWdtb2RlbC5jblwiXSxcbiAgR1JPUV9BUElfS0VZOiBbXCJhcGkuZ3JvcS5jb21cIl0sXG4gIExPVkFCTEVfQVBJX0tFWTogW1wiYWkuZ2F0ZXdheS5sb3ZhYmxlLmRldlwiXSxcbiAgT1BFTkFJX0FQSV9LRVk6IFtcImFwaS5vcGVuYWkuY29tXCJdLFxuICBPUEVOUk9VVEVSX0FQSV9LRVk6IFtcIm9wZW5yb3V0ZXIuYWlcIl0sXG59O1xuXG4vKipcbiAqIEd1YXJkYSBkZSBlZ3Jlc3MgdXNhZGEgQU5URVMgZG8gYGZldGNoYCBwZWxvcyBjaGFtYWRvcmVzIGRlIHByb3ZlZG9yLlxuICpcbiAqIFRleHRvIGFwZW5hcyAoc2VtIEROUyk6IMOpIG8gbWVzbW8gbsOtdmVsIGRlIHZlcmlmaWNhw6fDo28gcXVlIGBtZWRpYS1lZ3Jlc3NgXG4gKiB1c2EgZW0gcHJvZHXDp8OjbywgZSBuw6NvIGRlcGVuZGUgZGUgYERlbm8ucmVzb2x2ZURuc2Ag4oCUIEFQSSBJTlNUw4FWRUwgZG8gRGVub1xuICogcXVlIG8gU3VwYWJhc2UgRWRnZSBSdW50aW1lIG7Do28gZXhww7VlIHBvciBmbGFnLCBvbmRlIGEgY2hlY2FnZW0gcG9yIEROU1xuICogZmFsaGFyaWEgZW0gdG9kYSBjaGFtYWRhIGUgZGVycnViYXJpYSBhIElBIGludGVpcmEgKGZhaWwtY2xvc2VkKS5cbiAqIEEgdmFsaWRhw6fDo28gcG9yIEROUyByZXNvbHZpZG8gKGB2YWxpZGF0ZWRBaUZldGNoYCkgZmljYSBwcm9udGEgbm8gbcOzZHVsbyBlXG4gKiBlbnRyYSBxdWFuZG8gaG91dmVyIHByb3ZhIGRlIGBEZW5vLnJlc29sdmVEbnNgIG5vIHJ1bnRpbWUuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhc3NlcnRBaVByb3ZpZGVyRW5kcG9pbnQocmF3OiBzdHJpbmcpOiBVUkwge1xuICBjb25zdCByZXN1bHQgPSB2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludChyYXcpO1xuICBpZiAoIXJlc3VsdC5vaykge1xuICAgIHRocm93IG5ldyBFcnJvcihgRW5kcG9pbnQgZGUgcHJvdmVkb3IgZGUgSUEgaW52w6FsaWRvOiAke3Jlc3VsdC5yZWFzb259YCk7XG4gIH1cbiAgcmV0dXJuIHJlc3VsdC51cmw7XG59XG5cbmV4cG9ydCB0eXBlIEFpRW5kcG9pbnRWYWxpZGF0aW9uID1cbiAgfCB7IG9rOiB0cnVlOyB1cmw6IFVSTCB9XG4gIHwgeyBvazogZmFsc2U7IHJlYXNvbjogc3RyaW5nIH07XG5cbmV4cG9ydCB0eXBlIEFpUmVzb2x2ZWRFbmRwb2ludFZhbGlkYXRpb24gPVxuICB8IHsgb2s6IHRydWU7IHVybDogVVJMOyBhZGRyZXNzZXM6IHJlYWRvbmx5IHN0cmluZ1tdIH1cbiAgfCB7IG9rOiBmYWxzZTsgcmVhc29uOiBzdHJpbmcgfTtcblxuZXhwb3J0IHR5cGUgQWlTZWNyZXROYW1lVmFsaWRhdGlvbiA9XG4gIHwgeyBvazogdHJ1ZTsgdmFsdWU6IHN0cmluZyB9XG4gIHwgeyBvazogZmFsc2U7IHJlYXNvbjogc3RyaW5nIH07XG5cbi8qKiBMaXRlcmFsIGRlIElQIChJUHY0IG91IElQdjYpIOKAlCBlbmRwb2ludCBkZSBwcm92ZWRvciBkZXZlIHNlciBub21lIEROUywgbsOjbyBJUC4gKi9cbmZ1bmN0aW9uIGlzSXBMaXRlcmFsKGhvc3RuYW1lOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgY29uc3QgaG9zdCA9IGhvc3RuYW1lLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvXlxcW3xcXF0kL2csIFwiXCIpO1xuICBpZiAoL15cXGR7MSwzfShcXC5cXGR7MSwzfSl7M30kLy50ZXN0KGhvc3QpKSByZXR1cm4gdHJ1ZTtcbiAgcmV0dXJuIGhvc3QuaW5jbHVkZXMoXCI6XCIpO1xufVxuXG4vKipcbiAqIFZhbGlkYSBvIGVuZHBvaW50IGRlIHVtIHByb3ZlZG9yIGRlIElBLiBTw7MgcGFzc2EgSFRUUFMgcMO6YmxpY28sIHNlbVxuICogY3JlZGVuY2lhbCBlbWJ1dGlkYSwgc2VtIElQIChwcml2YWRvIG91IGxpdGVyYWwpLCBzZW0gcG9ydGEgbsOjbyBwYWRyw6NvIGUgc2VtXG4gKiBob3N0bmFtZSBpbnRlcm5vL2xvY2FsaG9zdC4gRGV2b2x2ZSBhIFVSTCBub3JtYWxpemFkYSBvdSBvIG1vdGl2byBkYSByZWN1c2EuXG4gKlxuICogU8OzIG8gVEVYVE8gZGEgVVJMIMOpIG9saGFkbyBhcXVpLiBVc2UgYHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWRgXG4gKiBhbnRlcyBkZSB1bWEgcmVxdWlzacOnw6NvIHJlYWwg4oCUIMOpIGVsYSBxdWUgcmVzb2x2ZSBvIEROUy5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50KHJhdzogc3RyaW5nKTogQWlFbmRwb2ludFZhbGlkYXRpb24ge1xuICBpZiAodHlwZW9mIHJhdyAhPT0gXCJzdHJpbmdcIikge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcImVuZHBvaW50IG7Do28gw6kgdGV4dG9cIiB9O1xuICB9XG4gIGNvbnN0IHRyaW1tZWQgPSByYXcudHJpbSgpO1xuICBpZiAodHJpbW1lZC5sZW5ndGggPT09IDApIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogXCJlbmRwb2ludCB2YXppb1wiIH07XG4gIH1cbiAgaWYgKHRyaW1tZWQubGVuZ3RoID4gTUFYX0VORFBPSU5UX0NIQVJTKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgZXhjZWRlIG8gdGFtYW5obyBtw6F4aW1vXCIgfTtcbiAgfVxuXG4gIC8vIEJhcnJhIGludmVydGlkYSBuw6NvIMOpIHBhcnRlIGRlIFVSTCB2w6FsaWRhIGUgYWxndW5zIHBhcnNlcnMgYSB0cmF0YW0gY29tbyBgL2BcbiAgLy8gKGBodHRwczovXFxldmlsLmNvbWAgdmlyYXJpYSBhdXRvcmlkYWRlIGR1cGxhKS5cbiAgaWYgKHRyaW1tZWQuaW5jbHVkZXMoXCJcXFxcXCIpKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgY29udMOpbSBiYXJyYSBpbnZlcnRpZGFcIiB9O1xuICB9XG4gIGlmICghdHJpbW1lZC5zdGFydHNXaXRoKFwiaHR0cHM6Ly9cIikpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogXCJlbmRwb2ludCBwcmVjaXNhIHNlciBodHRwc1wiIH07XG4gIH1cblxuICAvLyBBdXRvcmlkYWRlIENSVUEgKG8gcXVlIG8gcGFpbmVsIGRpZ2l0b3UpLCBhbnRlcyBkZSBxdWFscXVlciBub3JtYWxpemHDp8OjbzpcbiAgLy8gbyBwYXJzZXIgV0hBVFdHIGNvbnZlcnRlIGAlMzElMzIlMzcuMC4wLjFgIGUgZMOtZ2l0b3MgZnVsbC13aWR0aCBlbSBJUCwgZW50w6NvXG4gIC8vIGEgbGlzdGEgcG9zaXRpdmEgdGVtIGRlIHNlciBhcGxpY2FkYSBubyB0ZXh0bywgbsOjbyBubyBgdXJsLmhvc3RuYW1lYC5cbiAgY29uc3QgYXV0b3JpZGFkZUNydWEgPSB0cmltbWVkLnNsaWNlKFwiaHR0cHM6Ly9cIi5sZW5ndGgpLnNwbGl0KC9bLz8jXS8sIDEpWzBdID8/IFwiXCI7XG4gIGNvbnN0IGhvc3RDcnUgPSBhdXRvcmlkYWRlQ3J1YS5yZXBsYWNlKC86XFxkKyQvLCBcIlwiKTtcbiAgaWYgKCFIT1NUX0ZPUk1BVC50ZXN0KGhvc3RDcnUpKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgdXNhIGhvc3QgZm9yYSBkbyBmb3JtYXRvIHBlcm1pdGlkb1wiIH07XG4gIH1cblxuICBsZXQgdXJsOiBVUkw7XG4gIHRyeSB7XG4gICAgdXJsID0gbmV3IFVSTCh0cmltbWVkKTtcbiAgfSBjYXRjaCB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgbsOjbyDDqSB1bWEgVVJMIHbDoWxpZGFcIiB9O1xuICB9XG5cbiAgLy8gYGh0dHBzOi8vYCBqw6EgZm9pIGV4aWdpZG8gbm8gdGV4dG8gY3J1OyBvIHBhcnNlciBwb2RlIHRlciBsaWRvIG91dHJhIGNvaXNhXG4gIC8vIChleC46IGBodHRwczovXFxob3N0YCksIGVudMOjbyBhIGNoZWNhZ2VtIGNvbnRpbnVhIGFxdWkgY29tbyBkZWZlc2EgZW0gcHJvZnVuZGlkYWRlLlxuICBpZiAodXJsLnByb3RvY29sICE9PSBcImh0dHBzOlwiKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgcHJlY2lzYSBzZXIgaHR0cHNcIiB9O1xuICB9XG4gIC8vIFRlc3RlIG5hIGF1dG9yaWRhZGUgY3J1YSAobyBgVVJMYCBtb3ZlIHVzZXJpbmZvIHBhcmEgZm9yYSBkZSBgaG9zdGApOiBwZWdhXG4gIC8vIGB1c2VyOnBhc3NAYCBlIHRhbWLDqW0gYHVzZXJAYC4gTsOjbyDDqSBjb21wYXJhw6fDo28gZGUgY3JlZGVuY2lhbCwgZSBzaW0gcmVjdXNhXG4gIC8vIGRlIGNyZWRlbmNpYWwgZW1idXRpZGEg4oCUIGRhw60gbsOjbyB1c2FyIGB1c2VybmFtZWAvYHBhc3N3b3JkYCBkbyBvYmpldG8uXG4gIGNvbnN0IGF1dG9yaWRhZGUgPSB1cmwuaHJlZi5zbGljZSh1cmwucHJvdG9jb2wubGVuZ3RoICsgMikuc3BsaXQoL1svPyNdLywgMSlbMF07XG4gIGlmIChhdXRvcmlkYWRlLmluY2x1ZGVzKFwiQFwiKSkge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcImVuZHBvaW50IG7Do28gcG9kZSBjb250ZXIgY3JlZGVuY2lhbCBlbWJ1dGlkYVwiIH07XG4gIH1cbiAgaWYgKCFBTExPV0VEX0VYUExJQ0lUX1BPUlRTLmhhcyh1cmwucG9ydCkpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogXCJlbmRwb2ludCB1c2EgcG9ydGEgbsOjbyBwZXJtaXRpZGFcIiB9O1xuICB9XG5cbiAgY29uc3QgaG9zdG5hbWUgPSB1cmwuaG9zdG5hbWUudG9Mb3dlckNhc2UoKS5yZXBsYWNlKC9cXC4rJC8sIFwiXCIpO1xuICBpZiAoaG9zdG5hbWUubGVuZ3RoID09PSAwKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgc2VtIGhvc3RuYW1lXCIgfTtcbiAgfVxuICBpZiAoaXNCbG9ja2VkSXBBZGRyZXNzKGhvc3RuYW1lKSB8fCBpc0lwTGl0ZXJhbChob3N0bmFtZSkpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogXCJlbmRwb2ludCBhcG9udGEgcGFyYSBJUCBwcml2YWRvL2xpdGVyYWxcIiB9O1xuICB9XG4gIGlmICghaG9zdG5hbWUuaW5jbHVkZXMoXCIuXCIpKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgdXNhIGhvc3RuYW1lIHNlbSBkb23DrW5pbyBww7pibGljb1wiIH07XG4gIH1cbiAgZm9yIChjb25zdCBzdWZmaXggb2YgQkxPQ0tFRF9IT1NUTkFNRV9TVUZGSVhFUykge1xuICAgIGlmIChob3N0bmFtZSA9PT0gc3VmZml4IHx8IGhvc3RuYW1lLmVuZHNXaXRoKGAuJHtzdWZmaXh9YCkpIHtcbiAgICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcImVuZHBvaW50IGFwb250YSBwYXJhIGhvc3RuYW1lIGludGVybm9cIiB9O1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiB7IG9rOiB0cnVlLCB1cmwgfTtcbn1cblxuLyoqXG4gKiBWYWxpZGEgbyBub21lIGRvIHNlY3JldCBkZSBwcm92ZWRvciBjb250cmEgYSBBTExPV0xJU1QgZGUgY3JlZGVuY2lhaXMuXG4gKlxuICogVW0gbm9tZSB2YXppby9hdXNlbnRlIMOpIHJlY3VzYSDigJQgbyBjaGFtYWRvciBkZWNpZGUgbyBxdWUgZmF6ZXIgY29tIFwibsOjbyBow6FcbiAqIHNlY3JldFwiIGFudGVzIGRlIGNoYW1hciBlc3RhIGZ1bsOnw6NvLiBOb21lIGZvcmEgZGEgYWxsb3dsaXN0IChzZWNyZXQgZGVcbiAqIGluZnJhZXN0cnV0dXJhIG91IHF1YWxxdWVyIG91dHJvKSDDqSByZWN1c2EuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZUFpUHJvdmlkZXJTZWNyZXROYW1lKFxuICByYXc6IHN0cmluZyB8IG51bGwgfCB1bmRlZmluZWQsXG4pOiBBaVNlY3JldE5hbWVWYWxpZGF0aW9uIHtcbiAgaWYgKHR5cGVvZiByYXcgIT09IFwic3RyaW5nXCIgfHwgcmF3LnRyaW0oKSA9PT0gXCJcIikge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcIm5vbWUgZGUgc2VjcmV0IGF1c2VudGVcIiB9O1xuICB9XG4gIGNvbnN0IHZhbHVlID0gcmF3LnRyaW0oKTtcbiAgaWYgKCFBSV9QUk9WSURFUl9TRUNSRVRfQUxMT1dMSVNULmluY2x1ZGVzKHZhbHVlKSkge1xuICAgIHJldHVybiB7XG4gICAgICBvazogZmFsc2UsXG4gICAgICByZWFzb246IFwibm9tZSBkZSBzZWNyZXQgZm9yYSBkYSBhbGxvd2xpc3QgZGUgY3JlZGVuY2lhaXMgZGUgcHJvdmVkb3JcIixcbiAgICB9O1xuICB9XG4gIHJldHVybiB7IG9rOiB0cnVlLCB2YWx1ZSB9O1xufVxuXG4vKipcbiAqIFZhbGlkYSBvIG5vbWUgZG8gc2VjcmV0IEUgbyB2w61uY3VsbyBkZWxlIGNvbSBvIGRlc3Rpbm8gKElBLTAxNyk6IG8gbm9tZSB0ZW0gZGVcbiAqIGVzdGFyIG5hIGFsbG93bGlzdCBlIG8gaG9zdG5hbWUgZG8gZW5kcG9pbnQgKGh0dHBzKSB0ZW0gZGUgc2VyIHVtIGRvcyBob3N0c1xuICogZGVzc2Ugc2VjcmV0IGVtIGBBSV9QUk9WSURFUl9TRUNSRVRfSE9TVFNgLiBGYWlsLWNsb3NlZDogZW5kcG9pbnQgaW52w6FsaWRvLFxuICogbm9tZSBzZW0gaG9zdHMgbWFwZWFkb3Mgb3UgaG9zdCBkaWZlcmVudGUgw6kgcmVjdXNhLiBPIG1vdGl2byBudW5jYSB0cmF6IG9cbiAqIHZhbG9yIGRhIGNoYXZlIG5lbSBhIFVSTC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRlQWlQcm92aWRlclNlY3JldEJpbmRpbmcoXG4gIHNlY3JldE5hbWU6IHN0cmluZyB8IG51bGwgfCB1bmRlZmluZWQsXG4gIGVuZHBvaW50OiBzdHJpbmcsXG4pOiBBaVNlY3JldE5hbWVWYWxpZGF0aW9uIHtcbiAgY29uc3QgbmFtZSA9IHZhbGlkYXRlQWlQcm92aWRlclNlY3JldE5hbWUoc2VjcmV0TmFtZSk7XG4gIGlmICghbmFtZS5vaykgcmV0dXJuIG5hbWU7XG4gIGNvbnN0IGhvc3RzID0gT2JqZWN0LnByb3RvdHlwZS5oYXNPd25Qcm9wZXJ0eS5jYWxsKEFJX1BST1ZJREVSX1NFQ1JFVF9IT1NUUywgbmFtZS52YWx1ZSlcbiAgICA/IEFJX1BST1ZJREVSX1NFQ1JFVF9IT1NUU1tuYW1lLnZhbHVlXVxuICAgIDogdW5kZWZpbmVkO1xuICBpZiAoIWhvc3RzIHx8IGhvc3RzLmxlbmd0aCA9PT0gMCkge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcInNlY3JldCBzZW0gZGVzdGlubyBwZXJtaXRpZG8gY2FkYXN0cmFkb1wiIH07XG4gIH1cbiAgbGV0IHVybDogVVJMO1xuICB0cnkge1xuICAgIHVybCA9IG5ldyBVUkwodHlwZW9mIGVuZHBvaW50ID09PSBcInN0cmluZ1wiID8gZW5kcG9pbnQudHJpbSgpIDogXCJcIik7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcImVuZHBvaW50IG7Do28gw6kgdW1hIFVSTCB2w6FsaWRhXCIgfTtcbiAgfVxuICBpZiAodXJsLnByb3RvY29sICE9PSBcImh0dHBzOlwiKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246IFwiZW5kcG9pbnQgcHJlY2lzYSBzZXIgaHR0cHNcIiB9O1xuICB9XG4gIGNvbnN0IGhvc3RuYW1lID0gdXJsLmhvc3RuYW1lLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvXFwuKyQvLCBcIlwiKTtcbiAgaWYgKCFob3N0cy5pbmNsdWRlcyhob3N0bmFtZSkpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogXCJzZWNyZXQgbsOjbyBwb2RlIHNlciBlbnZpYWRvIGEgZXN0ZSBob3N0XCIgfTtcbiAgfVxuICByZXR1cm4gbmFtZTtcbn1cblxuLyoqIFJlc29sdmUgdW0gaG9zdG5hbWUgbm9zIGVuZGVyZcOnb3MgKElQdjQgZSBJUHY2KSBhIHF1ZSBlbGUgYXBvbnRhLiAqL1xuZXhwb3J0IHR5cGUgQWlIb3N0UmVzb2x2ZXIgPSAoaG9zdG5hbWU6IHN0cmluZykgPT4gUHJvbWlzZTxyZWFkb25seSBzdHJpbmdbXT47XG5cbi8qKlxuICogSUEtMDE2IOKAlCByZXNvbHZlciBkZSBDT05UUkFUTy4gTyBDSSByb2RhIGBkZW5vIHRlc3QgLS1hbGxvdy1uZXQ9MTI3LjAuMC4xYCwgc2VtXG4gKiByZXNvbHXDp8OjbyBETlMgcMO6YmxpY2E7IGNvbnRyYXRvcyBxdWUgZXhlcmNpdGFtIG8gaGFuZGxlciBSRUFMIGNvbSBgZmV0Y2hgXG4gKiBkdWJsYWRvIGZpeGFtIGEgcmVzb2x1w6fDo28gZG8gZW5kcG9pbnQgZG8gcHJvdmVkb3IgcG9yIGFxdWksIHNlbsOjbyBvIGVncmVzc1xuICogdmFsaWRhZG8gcmVjdXNhIGFudGVzIGRlIGNoZWdhciBhbyBkdWJsw6ouIEEgUE9Mw41USUNBIGRlIGVncmVzcyBuw6NvIG11ZGEgKG9cbiAqIGVuZGVyZcOnbyBkZXZvbHZpZG8gY29udGludWEgcGFzc2FuZG8gcG9yIGBpc0Jsb2NrZWRJcEFkZHJlc3NgKTsgc8OzIGEgY29uc3VsdGFcbiAqIEROUyBkZWl4YSBkZSBkZXBlbmRlciBkYSByZWRlIGRvIENJLiBgbnVsbGAgcmVzdGF1cmEgbyByZXNvbHZlciBkZSBwcm9kdcOnw6NvLlxuICovXG5sZXQgcmVzb2x2ZXJEZUNvbnRyYXRvOiBBaUhvc3RSZXNvbHZlciB8IG51bGwgPSBudWxsO1xuXG4vKiogSW5qZcOnw6NvIGV4Y2x1c2l2YSBkZSBjb250cmF0bzsgZW0gcHJvZHXDp8OjbyBuaW5ndcOpbSBjaGFtYSAoZGVmYXVsdCBgbnVsbGApLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHNldEFpSG9zdFJlc29sdmVyRm9yQ29udHJhY3RzKHJlc29sdmVyOiBBaUhvc3RSZXNvbHZlciB8IG51bGwpOiB2b2lkIHtcbiAgcmVzb2x2ZXJEZUNvbnRyYXRvID0gcmVzb2x2ZXI7XG59XG5cbi8qKlxuICogUmVzb2x2ZXIgcGFkcsOjbyBkZSBwcm9kdcOnw6NvOiBBICsgQUFBQSB2aWEgYERlbm8ucmVzb2x2ZURuc2AuIEZhbGhhIGRlIHVtYVxuICogZmFtw61saWEgbsOjbyBkZXJydWJhIGEgb3V0cmE7IHNlIE5FTkhVTUEgcmVzcG9uZGVyLCBsYW7Dp2EgKGUgYSBjaGFtYWRhIMOpXG4gKiByZWN1c2FkYSDigJQgZmFpbC1jbG9zZWQpLiBVbWEgcmVzcG9zdGEgdmF6aWEgbsOjbyDDqSBcInNlbSBETlNcIjogw6kgcmVjdXNhLlxuICpcbiAqIE5hcyB0YXJlZmFzIGRlIHRlc3RlL0NJIG8gcmVzb2x2ZXIgw6kgaW5qZXRhZG8gcGVsbyBwYXLDom1ldHJvIChgb3B0aW9ucy5yZXNvbHZlcmApXG4gKiBvdSBwb3IgYHNldEFpSG9zdFJlc29sdmVyRm9yQ29udHJhY3RzYCBxdWFuZG8gbyBoYW5kbGVyIMOpIGNoYW1hZG8gZGUgZm9yYS5cbiAqL1xuZXhwb3J0IGNvbnN0IGRlbm9BaUhvc3RSZXNvbHZlcjogQWlIb3N0UmVzb2x2ZXIgPSBhc3luYyAoaG9zdG5hbWUpID0+IHtcbiAgaWYgKHJlc29sdmVyRGVDb250cmF0byAhPT0gbnVsbCkgcmV0dXJuIGF3YWl0IHJlc29sdmVyRGVDb250cmF0byhob3N0bmFtZSk7XG4gIGNvbnN0IGFkZHJlc3Nlczogc3RyaW5nW10gPSBbXTtcbiAgbGV0IGFuc3dlcmVkID0gZmFsc2U7XG4gIHRyeSB7XG4gICAgY29uc3QgaXB2NCA9IGF3YWl0IERlbm8ucmVzb2x2ZURucyhob3N0bmFtZSwgXCJBXCIpO1xuICAgIGlmIChpcHY0Lmxlbmd0aCA+IDApIGFuc3dlcmVkID0gdHJ1ZTtcbiAgICBhZGRyZXNzZXMucHVzaCguLi5pcHY0KTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gZmFtw61saWEgc2VtIHJlZ2lzdHJvczogc8OzIMOpIGZhbGhhIHNlIG5lbmh1bWEgZmFtw61saWEgcmVzcG9uZGVyXG4gIH1cbiAgdHJ5IHtcbiAgICBjb25zdCBpcHY2ID0gYXdhaXQgRGVuby5yZXNvbHZlRG5zKGhvc3RuYW1lLCBcIkFBQUFcIik7XG4gICAgaWYgKGlwdjYubGVuZ3RoID4gMCkgYW5zd2VyZWQgPSB0cnVlO1xuICAgIGFkZHJlc3Nlcy5wdXNoKC4uLmlwdjYpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBpZGVtXG4gIH1cbiAgaWYgKCFhbnN3ZXJlZCkge1xuICAgIHRocm93IG5ldyBFcnJvcihcIkROUyBzZW0gcmVzcG9zdGEgcGFyYSBvIGhvc3RuYW1lXCIpO1xuICB9XG4gIHJldHVybiBhZGRyZXNzZXM7XG59O1xuXG4vKiogQ2hhdmUgY2Fuw7RuaWNhIGRlIHVtIGNvbmp1bnRvIGRlIGVuZGVyZcOnb3MgKG9yZGVtIG7Do28gaW1wb3J0YSwgY2FpeGEgbsOjbyBpbXBvcnRhKS4gKi9cbmZ1bmN0aW9uIGNhbm9uaWNhbEFkZHJlc3NTZXQoYWRkcmVzc2VzOiByZWFkb25seSBzdHJpbmdbXSk6IHN0cmluZyB7XG4gIHJldHVybiBhZGRyZXNzZXNcbiAgICAubWFwKChhZGRyZXNzKSA9PiBTdHJpbmcoYWRkcmVzcykudHJpbSgpLnRvTG93ZXJDYXNlKCkpXG4gICAgLnNvcnQoKVxuICAgIC5qb2luKFwiLFwiKTtcbn1cblxuLyoqXG4gKiBWYWxpZGEgbyBlbmRwb2ludCBURVhUTyBlIHJlc29sdmUgbyBETlMgZG8gaG9zdG5hbWUsIHJlY3VzYW5kbyBxdWFuZG9cbiAqIHF1YWxxdWVyIGVuZGVyZcOnbyByZXNvbHZpZG8gw6kgcHJpdmFkby9sb29wYmFjay9saW5rLWxvY2FsL21ldGFkYXRhIG91IHF1YW5kbyBhXG4gKiByZXNvbHXDp8OjbyBmYWxoYS92ZW0gdmF6aWEuIERldm9sdmUgYSBVUkwgZSBvcyBlbmRlcmXDp29zIHZhbGlkYWRvcy5cbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQoXG4gIHJhdzogc3RyaW5nLFxuICByZXNvbHZlcjogQWlIb3N0UmVzb2x2ZXIgPSBkZW5vQWlIb3N0UmVzb2x2ZXIsXG4pOiBQcm9taXNlPEFpUmVzb2x2ZWRFbmRwb2ludFZhbGlkYXRpb24+IHtcbiAgY29uc3QgdGV4dCA9IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50KHJhdyk7XG4gIGlmICghdGV4dC5vaykge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiB0ZXh0LnJlYXNvbiB9O1xuICB9XG5cbiAgY29uc3QgaG9zdG5hbWUgPSB0ZXh0LnVybC5ob3N0bmFtZS50b0xvd2VyQ2FzZSgpO1xuICBsZXQgYWRkcmVzc2VzOiByZWFkb25seSBzdHJpbmdbXTtcbiAgdHJ5IHtcbiAgICBhZGRyZXNzZXMgPSBhd2FpdCByZXNvbHZlcihob3N0bmFtZSk7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcIm7Do28gZm9pIHBvc3PDrXZlbCByZXNvbHZlciBvIEROUyBkbyBlbmRwb2ludFwiIH07XG4gIH1cbiAgaWYgKCFBcnJheS5pc0FycmF5KGFkZHJlc3NlcykgfHwgYWRkcmVzc2VzLmxlbmd0aCA9PT0gMCkge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiBcImVuZHBvaW50IG7Do28gcmVzb2x2ZSBwYXJhIG5lbmh1bSBlbmRlcmXDp29cIiB9O1xuICB9XG4gIGZvciAoY29uc3QgYWRkcmVzcyBvZiBhZGRyZXNzZXMpIHtcbiAgICBpZiAoXG4gICAgICB0eXBlb2YgYWRkcmVzcyAhPT0gXCJzdHJpbmdcIiB8fCBhZGRyZXNzLnRyaW0oKSA9PT0gXCJcIiB8fFxuICAgICAgaXNCbG9ja2VkSXBBZGRyZXNzKGFkZHJlc3MpXG4gICAgKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBvazogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogXCJob3N0bmFtZSBkbyBlbmRwb2ludCByZXNvbHZlIHBhcmEgZW5kZXJlw6dvIG7Do28gcMO6YmxpY29cIixcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgcmV0dXJuIHsgb2s6IHRydWUsIHVybDogdGV4dC51cmwsIGFkZHJlc3NlczogWy4uLmFkZHJlc3Nlc10gfTtcbn1cblxuZXhwb3J0IHR5cGUgQWlGZXRjaCA9IChpbnB1dDogc3RyaW5nLCBpbml0OiBSZXF1ZXN0SW5pdCkgPT4gUHJvbWlzZTxSZXNwb25zZT47XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGVkQWlGZXRjaE9wdGlvbnMge1xuICAvKiogVHJhbnNwb3J0ZSB1c2FkbyBub3Mgc2FsdG9zIChkZWZhdWx0OiBgZmV0Y2hgIGdsb2JhbCkuIEluamV0YWRvIG5vcyB0ZXN0ZXMuICovXG4gIGZldGNoZXI/OiBBaUZldGNoO1xuICAvKiogUmVzb2x2ZXIgRE5TIHVzYWRvIG5hIHZhbGlkYcOnw6NvIChkZWZhdWx0OiBgZGVub0FpSG9zdFJlc29sdmVyYCkuICovXG4gIHJlc29sdmVyPzogQWlIb3N0UmVzb2x2ZXI7XG4gIC8qKiBUZXRvIGRlIHJlZGlyZWN0cyBzZWd1aWRvcyAoZGVmYXVsdDogNSkuICovXG4gIG1heFJlZGlyZWN0cz86IG51bWJlcjtcbn1cblxuY29uc3QgUkVESVJFQ1RfU1RBVFVTRVMgPSBuZXcgU2V0KFszMDEsIDMwMiwgMzAzLCAzMDcsIDMwOF0pO1xuXG4vKipcbiAqIEZldGNoIGNvbSBwb2zDrXRpY2EgZGUgZWdyZXNzOiB2YWxpZGEgbyBlbmRwb2ludCBBTlRFUyBkYSBwcmltZWlyYSByZXF1aXNpw6fDo29cbiAqIChhbnRlcyBkZSBlbnZpYXIgcXVhbHF1ZXIgY2FiZcOnYWxobyksIHJlc29sdmUvdmFsaWRhIG8gRE5TIGRvIGhvc3QgZSByZXZhbGlkYVxuICogQ0FEQSByZWRpcmVjdCAoYHJlZGlyZWN0OiBcIm1hbnVhbFwiYCkuIERlc3Rpbm8gcHJpdmFkbyDigJQgaW5jbHVzaXZlIGhvc3RuYW1lIHF1ZVxuICogUkVTT0xWRSBwYXJhIElQIHByaXZhZG8g4oCUIG91IGZvcmEgZGEgcG9sw610aWNhIMOpIGJsb3F1ZWFkbyBjb20gYHRocm93YDogbnVuY2FcbiAqIGNoZWdhIGEgZW52aWFyIG8gY2FiZcOnYWxobyBgQXV0aG9yaXphdGlvbmAuXG4gKlxuICogUHJvdGXDp8OjbyBjb250cmEgRE5TIHJlYmluZGluZzogbyBjb25qdW50byBkZSBlbmRlcmXDp29zIGRvIGhvc3Qgw6kgcmVzb2x2aWRvIGVtXG4gKiBjYWRhIHJlcXVpc2nDp8Ojby9yZWRpcmVjdCBlIEZJWEFETyAocGluKSBwb3IgcmVxdWlzacOnw6NvLiBBbnRlcyBkbyBwcmltZWlyb1xuICogZW52aW8gYSByZXNvbHXDp8OjbyDDqSByZWZlaXRhIGUgcHJlY2lzYSBiYXRlciBjb20gYSBwcmltZWlyYSAoaG9zdCBxdWUgYWx0ZXJuYVxuICogcmVzcG9zdGFzIG91IHF1ZSBkZXZvbHZlIGVuZGVyZcOnbyBwcml2YWRvIG5hIHNlZ3VuZGEgY29uc3VsdGEgw6kgYmxvcXVlYWRvKTsgZW1cbiAqIGNhZGEgbm92byBlbnZpbyBhbyBtZXNtbyBob3N0IG8gY29uanVudG8gdGVtIGRlIGNvbnRpbnVhciBpZMOqbnRpY28uIEFzc2ltIG9cbiAqIGhvc3QgbsOjbyBjb25zZWd1ZSBcInRyb2NhciBkZSBlbmRlcmXDp29cIiBlbnRyZSBhIGNoZWNhZ2VtIGUgbyB1c28uXG4gKlxuICogUmVkaXJlY3QgcGFyYSBvdXRyYSBvcmlnZW0gKHByb3RvY29sbytob3N0K3BvcnRhIGRpZmVyZW50ZXMpIMOpIHJlY3VzYWRvOiBjb21vXG4gKiByZWVudmlhbW9zIG8gYGluaXRgIGludGVpcm8gZW0gY2FkYSBzYWx0bywgc2VndWlyIGNyb3NzLW9yaWdpbiBtYW5kYXJpYVxuICogYEF1dGhvcml6YXRpb25gL2B4LWFwaS1rZXlgIHBhcmEgdW0gaG9zdCBzZW0gdsOtbmN1bG8gY29tIG8gcHJvdmVkb3Ig4oCUIHBpb3IgcXVlXG4gKiBvIGZldGNoIHBhZHLDo28sIHF1ZSByZW1vdmUgYEF1dGhvcml6YXRpb25gIG5lc3NlIGNhc28uIEVtIDMwMywgb3UgZW0gMzAxLzMwMiBkZVxuICogdW0gUE9TVCwgbyBtw6l0b2RvIHZpcmEgR0VUIGUgbyBib2R5IMOpIGRlc2NhcnRhZG8gKHNlbcOibnRpY2EgZG8gcmVkaXJlY3QpLFxuICogbnVuY2EgcmVlbnZpYW5kbyBib2R5IGEgdW0gZGVzdGlubyBxdWUgcGVkaXUgR0VULlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdmFsaWRhdGVkQWlGZXRjaChcbiAgcmF3RW5kcG9pbnQ6IHN0cmluZyxcbiAgaW5pdDogUmVxdWVzdEluaXQsXG4gIG9wdGlvbnM6IFZhbGlkYXRlZEFpRmV0Y2hPcHRpb25zID0ge30sXG4pOiBQcm9taXNlPFJlc3BvbnNlPiB7XG4gIGNvbnN0IGZldGNoZXI6IEFpRmV0Y2ggPSBvcHRpb25zLmZldGNoZXIgPz8gKChpbnB1dCwgcmVxSW5pdCkgPT4gZmV0Y2goaW5wdXQsIHJlcUluaXQpKTtcbiAgY29uc3QgcmVzb2x2ZXIgPSBvcHRpb25zLnJlc29sdmVyID8/IGRlbm9BaUhvc3RSZXNvbHZlcjtcbiAgY29uc3QgbWF4UmVkaXJlY3RzID0gb3B0aW9ucy5tYXhSZWRpcmVjdHMgPz8gNTtcblxuICAvKiogRW5kZXJlw6dvcyB2YWxpZGFkb3MgcG9yIGhvc3RuYW1lLCBmaXhhZG9zIG5lc3RhIHJlcXVpc2nDp8OjbyAoYW50aS1yZWJpbmRpbmcpLiAqL1xuICBjb25zdCBwaW5uZWRCeUhvc3QgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xuXG4gIC8qKlxuICAgKiBSZXNvbHZlICsgdmFsaWRhIG8gaG9zdCBkbyBhbHZvIGUgY29uZmVyZSBhIGZpeGHDp8Ojby4gTmEgcHJpbWVpcmEgdmV6LFxuICAgKiByZWNvbmZlcmUgYSByZXNvbHXDp8OjbyBpbWVkaWF0YW1lbnRlIGFudGVzIGRvIGVudmlvOiBkdWFzIGNvbnN1bHRhcyBzZWd1aWRhc1xuICAgKiBxdWUgZGlzY29yZGVtIChvdSBxdWUgdHJhZ2FtIGVuZGVyZcOnbyBibG9xdWVhZG8pIGRlcnJ1YmFtIGEgcmVxdWlzacOnw6NvLlxuICAgKi9cbiAgY29uc3QgcmVzb2x2ZVBpbm5lZCA9IGFzeW5jICh0YXJnZXQ6IFVSTCk6IFByb21pc2U8dm9pZD4gPT4ge1xuICAgIGNvbnN0IGhvc3RuYW1lID0gdGFyZ2V0Lmhvc3RuYW1lLnRvTG93ZXJDYXNlKCk7XG4gICAgY29uc3QgZmlyc3QgPSBhd2FpdCB2YWxpZGF0ZUFpUHJvdmlkZXJFbmRwb2ludFJlc29sdmVkKHRhcmdldC50b1N0cmluZygpLCByZXNvbHZlcik7XG4gICAgaWYgKCFmaXJzdC5vaykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBFbmRwb2ludCBkZSBwcm92ZWRvciBkZSBJQSBpbnbDoWxpZG86ICR7Zmlyc3QucmVhc29ufWApO1xuICAgIH1cbiAgICBjb25zdCBjYW5vbmljYWwgPSBjYW5vbmljYWxBZGRyZXNzU2V0KGZpcnN0LmFkZHJlc3Nlcyk7XG5cbiAgICBjb25zdCBwaW5uZWQgPSBwaW5uZWRCeUhvc3QuZ2V0KGhvc3RuYW1lKTtcbiAgICBpZiAocGlubmVkID09PSB1bmRlZmluZWQpIHtcbiAgICAgIGNvbnN0IHNlY29uZCA9IGF3YWl0IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQodGFyZ2V0LnRvU3RyaW5nKCksIHJlc29sdmVyKTtcbiAgICAgIGlmICghc2Vjb25kLm9rKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgRW5kcG9pbnQgZGUgcHJvdmVkb3IgZGUgSUEgaW52w6FsaWRvOiAke3NlY29uZC5yZWFzb259YCk7XG4gICAgICB9XG4gICAgICBpZiAoY2Fub25pY2FsQWRkcmVzc1NldChzZWNvbmQuYWRkcmVzc2VzKSAhPT0gY2Fub25pY2FsKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgICBcIkROUyBkbyBwcm92ZWRvciBkZSBJQSBtdWRvdSBkdXJhbnRlIGEgdmFsaWRhw6fDo28gKHBvc3PDrXZlbCBETlMgcmViaW5kaW5nKVwiLFxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgcGlubmVkQnlIb3N0LnNldChob3N0bmFtZSwgY2Fub25pY2FsKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGNhbm9uaWNhbCAhPT0gcGlubmVkKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgIFwiRE5TIGRvIHByb3ZlZG9yIGRlIElBIG11ZG91IGR1cmFudGUgYSByZXF1aXNpw6fDo28gKHBvc3PDrXZlbCBETlMgcmViaW5kaW5nKVwiLFxuICAgICAgKTtcbiAgICB9XG4gIH07XG5cbiAgbGV0IG5leHRVcmwgPSByYXdFbmRwb2ludDtcbiAgbGV0IGhvcEluaXQ6IFJlcXVlc3RJbml0ID0geyAuLi5pbml0LCByZWRpcmVjdDogXCJtYW51YWxcIiB9O1xuICBmb3IgKGxldCBob3AgPSAwOyA7IGhvcCsrKSB7XG4gICAgbGV0IHRhcmdldFVybDogVVJMO1xuICAgIHRyeSB7XG4gICAgICB0YXJnZXRVcmwgPSBuZXcgVVJMKG5leHRVcmwpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiRW5kcG9pbnQgZGUgcHJvdmVkb3IgZGUgSUEgaW52w6FsaWRvOiBlbmRwb2ludCBuw6NvIMOpIHVtYSBVUkwgdsOhbGlkYVwiKTtcbiAgICB9XG4gICAgYXdhaXQgcmVzb2x2ZVBpbm5lZCh0YXJnZXRVcmwpO1xuXG4gICAgbGV0IHJlc3BvbnNlOiBSZXNwb25zZTtcbiAgICB0cnkge1xuICAgICAgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaGVyKHRhcmdldFVybC50b1N0cmluZygpLCBob3BJbml0KTtcbiAgICB9IGNhdGNoIChlcnIpIHtcbiAgICAgIHRocm93IGVyciBpbnN0YW5jZW9mIEVycm9yID8gZXJyIDogbmV3IEVycm9yKFN0cmluZyhlcnIpKTtcbiAgICB9XG5cbiAgICBpZiAoIVJFRElSRUNUX1NUQVRVU0VTLmhhcyhyZXNwb25zZS5zdGF0dXMpKSB7XG4gICAgICByZXR1cm4gcmVzcG9uc2U7XG4gICAgfVxuXG4gICAgY29uc3QgbG9jYXRpb24gPSByZXNwb25zZS5oZWFkZXJzLmdldChcImxvY2F0aW9uXCIpO1xuICAgIGF3YWl0IHJlc3BvbnNlLmJvZHk/LmNhbmNlbCgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICBpZiAoIWxvY2F0aW9uIHx8IGhvcCA+PSBtYXhSZWRpcmVjdHMpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIlJlZGlyZWN0IGRlIHByb3ZlZG9yIGRlIElBIHNlbSBkZXN0aW5vIHbDoWxpZG8gb3UgZW0gZXhjZXNzb1wiKTtcbiAgICB9XG5cbiAgICBsZXQgcmVkaXJlY3RVcmw6IFVSTDtcbiAgICB0cnkge1xuICAgICAgcmVkaXJlY3RVcmwgPSBuZXcgVVJMKGxvY2F0aW9uLCB0YXJnZXRVcmwpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiUmVkaXJlY3QgZGUgcHJvdmVkb3IgZGUgSUEgcGFyYSBkZXN0aW5vIGludsOhbGlkb1wiKTtcbiAgICB9XG4gICAgY29uc3QgbmV4dCA9IGF3YWl0IHZhbGlkYXRlQWlQcm92aWRlckVuZHBvaW50UmVzb2x2ZWQocmVkaXJlY3RVcmwudG9TdHJpbmcoKSwgcmVzb2x2ZXIpO1xuICAgIGlmICghbmV4dC5vaykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBSZWRpcmVjdCBkZSBwcm92ZWRvciBkZSBJQSBibG9xdWVhZG86ICR7bmV4dC5yZWFzb259YCk7XG4gICAgfVxuICAgIGlmIChuZXh0LnVybC5vcmlnaW4gIT09IHRhcmdldFVybC5vcmlnaW4pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIlJlZGlyZWN0IGRlIHByb3ZlZG9yIGRlIElBIHBhcmEgb3V0cmEgb3JpZ2VtIGJsb3F1ZWFkb1wiKTtcbiAgICB9XG5cbiAgICAvLyBTZW3Dom50aWNhIGRlIHJlZGlyZWN0OiAzMDMgc2VtcHJlIHZpcmEgR0VUIChmb3JhIEdFVC9IRUFEKTsgMzAxLzMwMiBkZSB1bVxuICAgIC8vIFBPU1QgdGFtYsOpbS4gTyBib2R5IGUgb3MgY2FiZcOnYWxob3MgZGUgY29udGXDumRvIG1vcnJlbSBjb20gbyBtw6l0b2RvLlxuICAgIGNvbnN0IG1ldGhvZCA9IChob3BJbml0Lm1ldGhvZCA/PyBcIkdFVFwiKS50b1VwcGVyQ2FzZSgpO1xuICAgIGlmIChcbiAgICAgIChyZXNwb25zZS5zdGF0dXMgPT09IDMwMyAmJiBtZXRob2QgIT09IFwiR0VUXCIgJiYgbWV0aG9kICE9PSBcIkhFQURcIikgfHxcbiAgICAgICgocmVzcG9uc2Uuc3RhdHVzID09PSAzMDEgfHwgcmVzcG9uc2Uuc3RhdHVzID09PSAzMDIpICYmIG1ldGhvZCA9PT0gXCJQT1NUXCIpXG4gICAgKSB7XG4gICAgICBjb25zdCBoZWFkZXJzID0gbmV3IEhlYWRlcnMoaG9wSW5pdC5oZWFkZXJzKTtcbiAgICAgIGhlYWRlcnMuZGVsZXRlKFwiY29udGVudC10eXBlXCIpO1xuICAgICAgaGVhZGVycy5kZWxldGUoXCJjb250ZW50LWxlbmd0aFwiKTtcbiAgICAgIGhvcEluaXQgPSB7IC4uLmhvcEluaXQsIG1ldGhvZDogXCJHRVRcIiwgYm9keTogbnVsbCwgaGVhZGVycyB9O1xuICAgIH1cblxuICAgIG5leHRVcmwgPSBuZXh0LnVybC50b1N0cmluZygpO1xuICB9XG59XG4iXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUE7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0NBc0NDLEdBRUQsU0FBUyxrQkFBa0IsUUFBUSxZQUFZO0FBRS9DLCtFQUErRSxHQUMvRSxNQUFNLHFCQUFxQjtBQUUzQixpRkFBaUYsR0FDakYsTUFBTSx5QkFBeUIsSUFBSSxJQUFJO0VBQUM7RUFBSTtDQUFNO0FBRWxELDBFQUEwRSxHQUMxRSxNQUFNLDRCQUE0QjtFQUNoQztFQUNBO0VBQ0E7RUFDQTtFQUNBO0VBQ0E7RUFDQTtDQUNEO0FBRUQ7Ozs7Ozs7Q0FPQyxHQUNELE1BQU0sY0FBYztBQUVwQjs7Ozs7Ozs7Ozs7O0NBWUMsR0FDRCxPQUFPLE1BQU0sK0JBQWtEO0VBQzdEO0VBQ0E7RUFDQTtFQUNBO0VBQ0E7RUFDQTtDQUNELENBQUM7QUFFRjs7Ozs7Ozs7Q0FRQyxHQUNELE9BQU8sTUFBTSwyQkFBd0U7RUFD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
// denoCacheMetadata=13101029139783473990,3808036720348933364