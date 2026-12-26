/**
 * Chaves de integração do gateway de mensagens (x-zapp-key).
 *
 * A chave em texto puro existe UMA vez: na resposta da criação/rotação
 * (edge integration-admin). O banco guarda apenas o HMAC-SHA256 com pepper
 * (`INTEGRATION_KEY_PEPPER`), então vazar a tabela não permite enviar nada.
 */

const KEY_PREFIX = "zk_live_";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export interface GeneratedIntegrationKey {
  /** Chave em texto puro — devolvida ao admin uma única vez, nunca persistida. */
  plaintext: string;
  /** Prefixo exibível (8 primeiros caracteres após `zk_live_`). */
  prefix: string;
}

function encodeBase62(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) {
    value = (value << 8n) | BigInt(byte);
  }
  let out = "";
  const base = BigInt(BASE62.length);
  while (value > 0n) {
    out = BASE62[Number(value % base)] + out;
    value /= base;
  }
  return out || "0";
}

/** Gera `zk_live_<base62>` com 32 bytes de entropia criptográfica. */
export function generateIntegrationKey(): GeneratedIntegrationKey {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const secret = encodeBase62(bytes);
  return {
    plaintext: `${KEY_PREFIX}${secret}`,
    prefix: `${KEY_PREFIX}${secret.slice(0, 8)}`,
  };
}

/** HMAC-SHA256(pepper, chave) em hex — é isso que vai para `integration_clients.key_hash`. */
export async function hashIntegrationKey(plaintext: string, pepper: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(plaintext));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}