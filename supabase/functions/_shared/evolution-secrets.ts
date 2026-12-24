/**
 * Remocao de segredo de QUALQUER resposta da Evolution que chega ao navegador.
 *
 * E005: a limpeza anterior so olhava `token`, `apikey`, `hash` e `Token` dentro
 * de `data`, `hash` e `instance`. Senha de proxy, secret de webhook e chaves
 * aninhadas voltavam inteiras em `instance-info`/`list-instances` para qualquer
 * usuario autenticado — e com a chave mais a URL publica da instancia se opera
 * a instancia fora do app.
 *
 * Regra: o nome da chave decide, em qualquer nivel e dentro de array. Valor
 * mascarado (nao removido) quando o cliente precisa saber que o campo existe:
 * `password`, `secret`, `token`, `apikey`/`api_key`, `*key`, `hash`.
 */

/** Chave cujo conteudo nunca pode sair do servidor. */
export function isSecretKey(key: string): boolean {
  const k = key.toLowerCase();
  const compacto = k.replace(/[^a-z0-9]/g, '');
  if (!compacto) return false;
  // "webhook_secret", "x-api-key": o separador marca a troca de palavra; sem
  // ele, "monkey"/"keyboard" nao sao chave de API.
  if (/(^|[^a-z0-9])(key|secret|password|token)$/.test(k)) return true;
  return (
    k === 'hash' ||
    k === 'token' ||
    k === 'secret' ||
    k === 'password' ||
    k === 'passwd' ||
    k === 'pwd' ||
    k === 'authorization' ||
    k === 'credential' ||
    k === 'credentials' ||
    k === 'apikey' ||
    k === 'accesstoken' ||
    k === 'refreshtoken' ||
    k === 'clientsecret' ||
    k.endsWith('apikey') ||
    /(^|[^a-z])key$/.test(k) ||
    k.endsWith('secret') ||
    k.endsWith('password') ||
    k.endsWith('token')
  );
}

/** Valor que substitui o segredo: o cliente ve que existe, nao o que e. */
export const SECRET_MASK = '***';

/**
 * Copia profunda trocando todo valor de chave secreta por `***`.
 * `null`/`false` continuam como estao: `webhook: null` e informacao legitima.
 */
export function redactSecrets<T>(value: T, depth = 0): T {
  if (depth > 12) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (isSecretKey(key)) {
      out[key] = item === null || item === undefined || item === '' ? item : SECRET_MASK;
    } else {
      out[key] = redactSecrets(item, depth + 1);
    }
  }
  return out as unknown as T;
}
