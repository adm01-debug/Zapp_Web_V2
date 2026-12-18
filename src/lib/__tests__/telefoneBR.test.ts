import { describe, it, expect } from 'vitest';
import { normalizarTelefoneBR } from '@/lib/telefoneBR';

function chave(entrada: string | null | undefined) {
  return normalizarTelefoneBR(entrada).chave;
}

function motivo(entrada: string | null | undefined) {
  const r = normalizarTelefoneBR(entrada);
  return 'motivo' in r ? r.motivo : null;
}

// ── celular ──────────────────────────────────────────────────────────────────

describe('normalizarTelefoneBR — celular', () => {
  it('11 dígitos sem país ganha o 55', () => expect(chave('11987654321')).toBe('5511987654321'));
  it('13 dígitos com país passa igual', () => expect(chave('5511987654321')).toBe('5511987654321'));
  it('formato +55 (11) 98765-4321', () => expect(chave('+55 (11) 98765-4321')).toBe('5511987654321'));
  it('formato (11) 98765-4321', () => expect(chave('(11) 98765-4321')).toBe('5511987654321'));
  it('marca como celular', () => {
    const r = normalizarTelefoneBR('11987654321');
    expect(r).toEqual({ chave: '5511987654321', ddd: 11, celular: true });
  });
  it('11 dígitos sem o nono dígito 9 é recusado', () => expect(motivo('11887654321')).toBe('celular_sem_nove'));
});

// ── fixo ─────────────────────────────────────────────────────────────────────

describe('normalizarTelefoneBR — fixo', () => {
  it('10 dígitos sem país ganha o 55', () => expect(chave('1132654321')).toBe('551132654321'));
  it('12 dígitos com país passa igual', () => expect(chave('551132654321')).toBe('551132654321'));
  it('marca como não-celular', () => {
    const r = normalizarTelefoneBR('1132654321');
    expect(r).toEqual({ chave: '551132654321', ddd: 11, celular: false });
  });
  it('celular escrito sem o nono dígito é recusado', () => expect(motivo('1198765432')).toBe('fixo_invalido'));
  it('primeiro dígito 6 não é fixo válido', () => expect(motivo('1162654321')).toBe('fixo_invalido'));
});

// ── recusas ──────────────────────────────────────────────────────────────────

describe('normalizarTelefoneBR — recusas', () => {
  it('vazio', () => expect(motivo('')).toBe('vazio'));
  it('null', () => expect(motivo(null)).toBe('vazio'));
  it('undefined', () => expect(motivo(undefined)).toBe('vazio'));
  it('só pontuação', () => expect(motivo('() - +')).toBe('vazio'));
  it('ramal interno de 4 dígitos', () => expect(motivo('4321')).toBe('curto'));
  it('número sem DDD', () => expect(motivo('32654321')).toBe('curto'));
  it('DDD inexistente (20)', () => expect(motivo('2032654321')).toBe('ddd_invalido'));
  it('DDD inexistente (23)', () => expect(motivo('2398765432')).toBe('ddd_invalido'));
  it('dígitos demais', () => expect(motivo('5511987654321999')).toBe('longo'));
  it('LID de grupo do WhatsApp (15 dígitos) não passa', () => expect(chave('123456789012345')).toBeNull());
});

// ── o 55 ambíguo (DDD 55 é Santa Maria/RS) ───────────────────────────────────

describe('normalizarTelefoneBR — DDD 55', () => {
  it('celular do DDD 55 sem país', () => expect(chave('55987654321')).toBe('5555987654321'));
  it('celular do DDD 55 com país', () => expect(chave('5555987654321')).toBe('5555987654321'));
  it('fixo do DDD 55 sem país', () => expect(chave('5532654321')).toBe('555532654321'));
});
