/**
 * IA-094 — chave determinística da tarefa de uma promessa.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { promiseTaskKey } from '../promiseTaskKey';

const UUID_V5 = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('promiseTaskKey', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mesma entrada gera a mesma chave, no formato UUID v5', async () => {
    const a = await promiseTaskKey('c1', 'Enviar proposta até sexta');
    const b = await promiseTaskKey('c1', 'Enviar proposta até sexta');
    expect(a).toMatch(UUID_V5);
    expect(a).toBe(b);
  });

  it('contato diferente gera chave diferente', async () => {
    expect(await promiseTaskKey('c1', 'Enviar proposta')).not.toBe(await promiseTaskKey('c2', 'Enviar proposta'));
  });

  it('texto diferente gera chave diferente', async () => {
    expect(await promiseTaskKey('c1', 'Enviar proposta')).not.toBe(await promiseTaskKey('c1', 'Enviar amostra'));
  });

  it('normaliza espaços e caixa', async () => {
    expect(await promiseTaskKey('c1', ' Enviar  Proposta ')).toBe(await promiseTaskKey('c1', 'enviar proposta'));
  });

  it('sem crypto.subtle devolve null (quem cria cai no uuid aleatório)', async () => {
    vi.stubGlobal('crypto', {});
    expect(await promiseTaskKey('c1', 'Enviar proposta')).toBeNull();
  });
});
