/**
 * Porteiro pós-login (E022): login social/código passa pela política de rede e
 * pela conta ativa.
 *
 * O defeito que estes casos travam: `SSOCallback` navegava assim que via sessão,
 * e a sessão do Google/OTP nasce direto do GoTrue — sem passar por `auth-login`.
 * Basta o teste rodar as MESMAS regras do login por senha e, na recusa, revogar
 * a sessão; caso contrário o usuário de teste desativado continua entrando.
 */
import { assertEquals } from "jsr:@std/assert@1";
import { handlePostLoginGate, type PostLoginGateDeps } from "./index.ts";

const USER_ID = "9f1e0f4e-1c1a-4b0f-9a3f-0f0f0f0f0f0f";

interface Chamadas {
  policy: Array<Record<string, unknown>>;
  revogados: string[];
  getUser: number;
}

function deps(opts: {
  policy?: unknown;
  policyErro?: unknown;
  perfil?: { data: { is_active: boolean | null } | null; error: unknown };
  revokeErro?: unknown;
  tokenValido?: boolean;
} = {}): { deps: PostLoginGateDeps; chamadas: Chamadas } {
  const chamadas: Chamadas = { policy: [], revogados: [], getUser: 0 };
  const policy =
    opts.policy === undefined
      ? [{ allowed: true, rate_limit_max_requests: 30, rate_limit_window_seconds: 60 }]
      : opts.policy;
  const perfil = opts.perfil ?? { data: { is_active: true }, error: null };

  return {
    chamadas,
    deps: {
      admin: {
        rpc: (fn: string, args: Record<string, unknown>) => {
          if (fn === "resolve_network_policy") {
            chamadas.policy.push(args);
            return Promise.resolve({ data: policy, error: opts.policyErro ?? null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: () => Promise.resolve(perfil) }),
          }),
        }),
      },
      getUser: () => {
        chamadas.getUser += 1;
        const valido = opts.tokenValido ?? true;
        return Promise.resolve({
          data: { user: valido ? { id: USER_ID } : null },
          error: valido ? null : { message: "invalid JWT" },
        });
      },
      revokeSessions: (userId: string) => {
        chamadas.revogados.push(userId);
        return Promise.resolve({ error: opts.revokeErro ?? null });
      },
    } as unknown as PostLoginGateDeps,
  };
}

function req(token: string | null = "token-do-google"): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request("https://projeto.supabase.co/functions/v1/post-login-gate", {
    method: "POST",
    headers,
  });
}

Deno.test("usuário ativo com rede liberada entra", async () => {
  const { deps: d, chamadas } = deps();
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true });
  assertEquals(chamadas.policy.length, 1);
  assertEquals(chamadas.revogados, []);
});

Deno.test("sem token: 401 e nenhuma consulta", async () => {
  const { deps: d, chamadas } = deps();
  const res = await handlePostLoginGate(req(null), d);

  assertEquals(res.status, 401);
  assertEquals(chamadas.policy.length, 0);
  assertEquals(chamadas.revogados, []);
});

Deno.test("token inválido: 401 e nenhuma consulta", async () => {
  const { deps: d, chamadas } = deps({ tokenValido: false });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 401);
  assertEquals(chamadas.policy.length, 0);
  assertEquals(chamadas.revogados, []);
});

Deno.test("rede negada: 403 e a sessão do provedor social é revogada", async () => {
  const { deps: d, chamadas } = deps({
    policy: [{ allowed: false, reason: "ip_blocked" }],
  });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "Access denied" });
  assertEquals(chamadas.revogados, [USER_ID]);
});

Deno.test("conta inativa: 403 com o mesmo corpo da rede, e sessão revogada", async () => {
  const { deps: d, chamadas } = deps({ perfil: { data: { is_active: false }, error: null } });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "Access denied" });
  assertEquals(chamadas.revogados, [USER_ID]);
});

Deno.test("perfil ausente ou com is_active nulo: 403 e sessão revogada", async () => {
  for (const perfil of [
    { data: null, error: null },
    { data: { is_active: null }, error: null },
  ]) {
    const { deps: d, chamadas } = deps({ perfil });
    const res = await handlePostLoginGate(req(), d);
    assertEquals(res.status, 403);
    assertEquals(chamadas.revogados, [USER_ID]);
  }
});

Deno.test("política indisponível: 503 e sessão revogada (fail-closed do ADR-012)", async () => {
  const { deps: d, chamadas } = deps({ policyErro: { message: "timeout" } });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 503);
  assertEquals(chamadas.revogados, [USER_ID]);
});

Deno.test("política sem decisão booleana: 503 e sessão revogada", async () => {
  const { deps: d, chamadas } = deps({ policy: [] });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 503);
  assertEquals(chamadas.revogados, [USER_ID]);
});

Deno.test("leitura do perfil falhou: 503 e sessão revogada", async () => {
  const { deps: d, chamadas } = deps({
    perfil: { data: null, error: { message: "connection reset" } },
  });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 503);
  assertEquals(chamadas.revogados, [USER_ID]);
});

Deno.test("revogação que falha não vira 'negado': 503 sem afirmar que derrubou", async () => {
  const { deps: d } = deps({
    perfil: { data: { is_active: false }, error: null },
    revokeErro: { message: "rpc failed" },
  });
  const res = await handlePostLoginGate(req(), d);

  assertEquals(res.status, 503);
});

Deno.test("método diferente de POST: 405", async () => {
  const { deps: d } = deps();
  const res = await handlePostLoginGate(
    new Request("https://projeto.supabase.co/functions/v1/post-login-gate", { method: "GET" }),
    d,
  );
  assertEquals(res.status, 405);
});