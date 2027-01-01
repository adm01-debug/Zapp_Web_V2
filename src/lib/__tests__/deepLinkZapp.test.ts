import { describe, it, expect } from 'vitest';
import {
  DEEP_LINK_GRUPOS_MAX,
  DEEP_LINK_RASCUNHO_URL_MAX,
  normalizarRascunhoUrlDeepLink,
  DEEP_LINK_TEXTO_MAX,
  lerDestinoDeepLink,
  normalizarGruposDeepLink,
  normalizarTelefoneDeepLink,
  normalizarTextoDeepLink,
  temDestinoDeepLink,
  urlSemDestinoDeepLink,
} from '@/lib/deepLinkZapp';

/**
 * Link externo que abre o Zapp com destinatário e mensagem prontos.
 *
 * Caso que este teste protege: o emissor (Promo Finance e afins) manda o
 * telefone com formata??o e o grupo com mai?sculas; sem normalizar, o contato
 * "não existe" e a mensagem se perde silenciosamente no inbox vazio.
 */

const GRUPO_A = '11111111-1111-4111-8111-111111111111';
const GRUPO_B = '22222222-2222-4222-8222-222222222222';

describe('normalizarTelefoneDeepLink', () => {
  it('formata para 55 + DDD + número', () => {
    expect(normalizarTelefoneDeepLink('(64) 99999-1234')).toBe('5564999991234');
    expect(normalizarTelefoneDeepLink('5564999991234')).toBe('5564999991234');
    expect(normalizarTelefoneDeepLink('6499991234')).toBe('556499991234');
  });

  it('recusa o que não é telefone brasileiro completo', () => {
    expect(normalizarTelefoneDeepLink('1234')).toBeNull();
    expect(normalizarTelefoneDeepLink('')).toBeNull();
    expect(normalizarTelefoneDeepLink(null)).toBeNull();
    expect(normalizarTelefoneDeepLink('123456789012345')).toBeNull();
  });
});

describe('normalizarGruposDeepLink', () => {
  it('aceita só UUID, sem repetir e em minúsculas', () => {
    expect(normalizarGruposDeepLink(`${GRUPO_A.toUpperCase()}, ${GRUPO_A}, lixo`)).toEqual([GRUPO_A]);
    expect(normalizarGruposDeepLink(`${GRUPO_A},${GRUPO_B}`)).toEqual([GRUPO_A, GRUPO_B]);
  });

  it('respeita o teto de grupos', () => {
    const muitos = Array.from({ length: DEEP_LINK_GRUPOS_MAX + 5 }, (_, i) =>
      `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`);
    expect(normalizarGruposDeepLink(muitos.join(','))).toHaveLength(DEEP_LINK_GRUPOS_MAX);
  });
});

describe('normalizarTextoDeepLink', () => {
  it('apara as pontas e corta no teto', () => {
    expect(normalizarTextoDeepLink('  olá  ')).toBe('olá');
    expect(normalizarTextoDeepLink('x'.repeat(DEEP_LINK_TEXTO_MAX + 10))).toHaveLength(DEEP_LINK_TEXTO_MAX);
    expect(normalizarTextoDeepLink('   ')).toBeNull();
  });
});

describe('lerDestinoDeepLink', () => {
  it('lê telefone, texto, origem e ref', () => {
    expect(lerDestinoDeepLink('?view=inbox&telefone=64999991234&texto=Segue%20a%20cobran%C3%A7a&origem=finance&ref=123')).toEqual({
      telefone: '5564999991234',
      grupos: [],
      texto: 'Segue a cobrança',
      rascunhoUrl: null,
      origem: 'finance',
      ref: '123',
    });
  });

  it('lê grupos para o broadcast', () => {
    const destino = lerDestinoDeepLink(`?view=groups&grupos=${GRUPO_A},${GRUPO_B}&texto=Aviso`);
    expect(destino.grupos).toEqual([GRUPO_A, GRUPO_B]);
    expect(destino.telefone).toBeNull();
    expect(destino.texto).toBe('Aviso');
  });
});

describe('rascunho por draft_url (issue #4086)', () => {
  const RASCUNHO = 'https://finance.example/api/rascunho/123?token=abc';

  it('lê draft_url e rascunho_url quando o texto não vem na URL', () => {
    expect(lerDestinoDeepLink(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(RASCUNHO)}`).rascunhoUrl).toBe(RASCUNHO);
    expect(lerDestinoDeepLink(`?view=inbox&telefone=64999991234&rascunho_url=${encodeURIComponent(RASCUNHO)}`).rascunhoUrl).toBe(RASCUNHO);
    expect(lerDestinoDeepLink('?view=inbox&telefone=64999991234').rascunhoUrl).toBeNull();
  });

  it('recusa endereço que não é HTTPS', () => {
    expect(normalizarRascunhoUrlDeepLink('http://finance.example/r/1')).toBeNull();
    expect(normalizarRascunhoUrlDeepLink('javascript:alert(1)')).toBeNull();
    expect(normalizarRascunhoUrlDeepLink('  ')).toBeNull();
    expect(normalizarRascunhoUrlDeepLink(null)).toBeNull();
  });

  it('recusa endereço acima do teto e endereço inválido', () => {
    expect(normalizarRascunhoUrlDeepLink(`https://finance.example/${'a'.repeat(DEEP_LINK_RASCUNHO_URL_MAX)}`)).toBeNull();
    expect(normalizarRascunhoUrlDeepLink('nao e url')).toBeNull();
  });

  it('urlSemDestinoDeepLink também apaga o rascunho', () => {
    const url = urlSemDestinoDeepLink(
      `https://zapp.example/?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(RASCUNHO)}&rascunho_url=${encodeURIComponent(RASCUNHO)}`,
    );
    const params = new URL(url).searchParams;
    expect(params.get('draft_url')).toBeNull();
    expect(params.get('rascunho_url')).toBeNull();
    expect(params.get('view')).toBe('inbox');
  });

  it('urlSemDestinoDeepLink também apaga draft, origem e ref do link do Zapp', () => {
    const url = urlSemDestinoDeepLink(
      'https://zapp.example/?view=inbox&telefone=64999991234&draft=0123456789abcdef0123456789abcdef&origem=finance&ref=42',
    );
    const params = new URL(url).searchParams;
    expect(params.get('draft')).toBeNull();
    expect(params.get('telefone')).toBeNull();
    expect(params.get('origem')).toBeNull();
    expect(params.get('ref')).toBeNull();
    expect(params.get('view')).toBe('inbox');
    expect(url).not.toContain('0123456789abcdef0123456789abcdef');
  });
});

describe('temDestinoDeepLink', () => {
  it('só considera link com destinatário', () => {
    expect(temDestinoDeepLink('?view=inbox&telefone=64999991234')).toBe(true);
    expect(temDestinoDeepLink(`?grupos=${GRUPO_A}`)).toBe(true);
    expect(temDestinoDeepLink('?view=inbox')).toBe(false);
    expect(temDestinoDeepLink('')).toBe(false);
  });
});

describe('urlSemDestinoDeepLink', () => {
  it('remove o link e preserva a view', () => {
    const url = urlSemDestinoDeepLink(
      `https://zapp.example/?view=inbox&telefone=64999991234&texto=oi&origem=finance&ref=9&outro=1`,
    );
    const params = new URL(url).searchParams;
    expect(params.get('view')).toBe('inbox');
    expect(params.get('outro')).toBe('1');
    for (const chave of ['telefone', 'texto', 'origem', 'ref']) expect(params.get(chave)).toBeNull();
  });
});
