// deno-lint-ignore-file no-import-prefix -- asserts no padrao dos testes de _shared.
import { assertEquals, assertFalse, assertStringIncludes } from 'jsr:@std/assert@1';
import { isSecretKey, redactSecrets, SECRET_MASK } from './evolution-secrets.ts';

function coletarStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => coletarStrings(v, out));
  else if (value && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach((v) => coletarStrings(v, out));
  }
  return out;
}

Deno.test('E005: segredo some em tres niveis e dentro de array', () => {
  const bruto = {
    instance: {
      instanceName: 'vendas',
      apikey: 'KEY-GLOBAL',
      token: 'TOKEN-INSTANCIA',
      hash: 'HASH-ANTIGO',
      deep: {
        proxy: {
          host: 'proxy.promo.test',
          port: 8080,
          password: 'SENHA-PROXY',
          username: 'promo',
        },
        secret: 'SEGREDO-NIVEL-2',
        sub: { apiKey: 'CHAVE-NIVEL-3', webhook_secret: 'SEGREDO-HOOK' },
      },
    },
    data: [
      { name: 'a', token: 'TOKEN-A', nested: [{ hash: 'HASH-A' }] },
      { name: 'b', password: 'SENHA-B' },
    ],
  };

  const limpo = redactSecrets(bruto);
  const textos = coletarStrings(limpo).join('|');

  for (const segredo of [
    'KEY-GLOBAL', 'TOKEN-INSTANCIA', 'HASH-ANTIGO', 'SENHA-PROXY',
    'SEGREDO-NIVEL-2', 'CHAVE-NIVEL-3', 'SEGREDO-HOOK', 'TOKEN-A', 'HASH-A', 'SENHA-B',
  ]) {
    assertFalse(textos.includes(segredo), `segredo vazou: ${segredo}`);
  }

  // o que nao e segredo continua legivel
  assertEquals(limpo.instance.instanceName, 'vendas');
  assertEquals(limpo.instance.deep.proxy.host, 'proxy.promo.test');
  assertEquals(limpo.instance.deep.proxy.port, 8080);
  assertEquals(limpo.data[0].name, 'a');
  // o cliente ve que o campo existe
  assertEquals(limpo.instance.deep.proxy.password, SECRET_MASK);
  assertStringIncludes(JSON.stringify(limpo), SECRET_MASK);
});

Deno.test('E005: chave secreta e reconhecida por nome, em qualquer caixa e formato', () => {
  for (const k of ['token', 'Token', 'API_KEY', 'apikey', 'apiKey', 'hash', 'password',
    'proxy_password', 'clientSecret', 'webhook-secret', 'access_token', 'refreshToken',
    'Authorization', 'EVOLUTION_KEY', 'instanceToken']) {
    assertEquals(isSecretKey(k), true, `deveria ser segredo: ${k}`);
  }
  for (const k of ['instanceName', 'status', 'port', 'host', 'keyboard', 'monkey', 'name', 'url']) {
    assertEquals(isSecretKey(k), false, `nao deveria ser segredo: ${k}`);
  }
});

Deno.test('E005: null e string vazia continuam como estao (informacao legitima)', () => {
  const limpo = redactSecrets({ token: null, apikey: '', webhook: null });
  assertEquals(limpo.token, null);
  assertEquals(limpo.apikey, '');
  assertEquals(limpo.webhook, null);
});

Deno.test('E005: nao muta o objeto original', () => {
  const bruto = { instance: { token: 'T' } };
  redactSecrets(bruto);
  assertEquals(bruto.instance.token, 'T');
});
