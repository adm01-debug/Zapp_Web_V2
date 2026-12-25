/**
 * IP real de quem chamou, para trava de login e política de rede.
 *
 * Medido em 23/12/2026 nas edges hospedadas do Supabase: `x-forwarded-for` chega
 * como "IP real, ..., proxy interno" e o ÚLTIMO item muda a cada chamada, então
 * um limite com ele na chave nunca acumula. `cf-connecting-ip` traz o IP real, e
 * a Cloudflare responde 403 a quem tenta enviá-lo; um `x-forwarded-for` do
 * cliente não altera o primeiro item.
 *
 * `getClientIP` (validation.ts) segue como está: dezenas de edges o usam com
 * limites de 5 a 20/min, que barrariam o escritório inteiro atrás de um IP só.
 */
export function getRealClientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
}
