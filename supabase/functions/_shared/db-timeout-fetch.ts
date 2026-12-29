// Banco que não responde tem de virar erro rápido. Em 22/12 cada chamada presa segurava uma das poucas
// conexões e empurrava a queda para a frente. Só consulta ao banco tem prazo: arquivo grande no Storage
// e publicação de tempo real seguem sem ele.
export const DB_TIMEOUT_MS = 8_000;

export function dbTimeoutFetch(timeoutMs = DB_TIMEOUT_MS, base: typeof fetch = fetch): typeof fetch {
  return (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!new URL(url).pathname.startsWith("/rest/v1/")) return base(input, init);
    const deadline = AbortSignal.timeout(timeoutMs);
    return base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline });
  };
}
