import { describe, expect, it } from 'vitest';
import { buildHelloChamadaUrl, helloBaseUrl, normalizarTelefoneHello } from '@/lib/helloWeb';

describe('normalizarTelefoneHello', () => {
  it('aceita celular com 11 digitos e devolve com o 55 na frente', () => {
    expect(normalizarTelefoneHello('(11) 98888-7777')).toBe('5511988887777');
  });

  it('nao duplica o 55 de quem ja veio em E.164', () => {
    expect(normalizarTelefoneHello('+55 11 98888-7777')).toBe('5511988887777');
  });

  it('aceita fixo com 10 digitos', () => {
    expect(normalizarTelefoneHello('1133334444')).toBe('551133334444');
  });

  it('recusa incompleto, vazio, ausente ou com digitos demais', () => {
    expect(normalizarTelefoneHello('1234')).toBeNull();
    expect(normalizarTelefoneHello('')).toBeNull();
    expect(normalizarTelefoneHello(null)).toBeNull();
    expect(normalizarTelefoneHello(undefined)).toBeNull();
    expect(normalizarTelefoneHello('5511988887777999')).toBeNull();
  });
});

describe('buildHelloChamadaUrl', () => {
  it('monta a rota do softphone com origem zapp', () => {
    expect(buildHelloChamadaUrl('(11) 98888-7777')).toBe(
      'https://hello-v3.vercel.app/calls?tel=5511988887777&origem=zapp',
    );
  });

  it('leva ref e nome quando vieram, escapados', () => {
    expect(buildHelloChamadaUrl('11988887777', { ref: 'msg-1', nome: 'Falar com Ana & Cia' })).toBe(
      'https://hello-v3.vercel.app/calls?tel=5511988887777&origem=zapp&ref=msg-1&nome=Falar+com+Ana+%26+Cia',
    );
  });

  it('omite ref e nome quando nao vieram', () => {
    const url = buildHelloChamadaUrl('11988887777', { ref: null, nome: '' });
    expect(url).not.toContain('ref=');
    expect(url).not.toContain('nome=');
  });

  it('devolve null quando o numero esta incompleto', () => {
    expect(buildHelloChamadaUrl('1234')).toBeNull();
    expect(buildHelloChamadaUrl(null)).toBeNull();
  });
});

describe('helloBaseUrl', () => {
  it('usa o endereco de producao quando VITE_HELLO_URL nao esta definida', () => {
    expect(helloBaseUrl()).toBe('https://hello-v3.vercel.app');
  });
});
