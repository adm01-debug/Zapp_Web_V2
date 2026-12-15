import { describe, it, expect } from 'vitest';
import {
  DEEP_LINK_GRUPOS_MAX,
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
