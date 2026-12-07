import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * A edge `recover-corrupted-audios` tem DOIS modos e a diferença é o que o clique
 * faz no servidor: `dry_run: true` confere sem alterar nada; `dry_run: false`
 * regrava o áudio corrompido. O teste prende essa fronteira: cada função do hook
 * manda o seu `dry_run`, e corpo fora do contrato nunca vira sucesso.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));
vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { useReparoAudios, mapReparoAudios, mensagemDeRecusa } from '../useReparoAudios';

beforeEach(() => {
  invoke.mockReset();
});

describe('mapReparoAudios', () => {
  it('fila terminada vira modo fim', () => {
    expect(mapReparoAudios({ done: true, message: 'No more audios to process', offset: 60 }))
      .toEqual({ modo: 'fim', offset: 60 });
  });

  it('conferência traz o tamanho do lote, as instâncias sem repetir e a amostra', () => {
    const r = mapReparoAudios({
      dry_run: true,
      batch_size: 20,
      offset: 0,
      instance: null,
      instances: [
        { external_id: 'A', instance: 'PRINCIPAL' },
        { external_id: 'B', instance: 'PRINCIPAL' },
        { external_id: 'C', instance: 'SECUNDARIA' },
      ],
      sample_ids: ['A', 'B', 'C'],
    });
    expect(r).toEqual({
      modo: 'conferencia',
      lote: 20,
      offset: 0,
      instancias: ['PRINCIPAL', 'SECUNDARIA'],
      amostra: ['A', 'B', 'C'],
    });
  });

  it('lote de uma só conexão usa o campo instance', () => {
    const r = mapReparoAudios({ dry_run: true, batch_size: 5, offset: 10, instance: 'PRINCIPAL', instances: [] });
    expect(r).toMatchObject({ modo: 'conferencia', instancias: ['PRINCIPAL'] });
  });

  it('execução separa recuperado, intacto e falha, e guarda os motivos', () => {
    const r = mapReparoAudios({
      recovered: 3, skipped: 15, failed: 2,
      errors: ['X: no base64 from API', 'Y: invalid audio bytes'],
      batch_size: 20, offset: 40, next_offset: 60,
    });
    expect(r).toEqual({
      modo: 'execucao',
      recuperados: 3,
      intactos: 15,
      falhas: 2,
      erros: ['X: no base64 from API', 'Y: invalid audio bytes'],
      lote: 20,
      offset: 40,
      proximoOffset: 60,
    });
  });

  it('corpo fora do contrato não vira sucesso', () => {
    expect(mapReparoAudios(null)).toBeNull();
    expect(mapReparoAudios('texto')).toBeNull();
    expect(mapReparoAudios({ qualquer: 'coisa' })).toBeNull();
  });
});

describe('mensagemDeRecusa', () => {
  it('403 fala de permissão e 401 de sessão', () => {
    expect(mensagemDeRecusa(403)).toContain('administrador ou supervisor');
    expect(mensagemDeRecusa(401)).toContain('sessão');
    expect(mensagemDeRecusa(500)).toContain('servidor');
  });
});

describe('useReparoAudios', () => {
  it('conferir manda dry_run true e não repara nada', async () => {
    invoke.mockResolvedValue({ data: { dry_run: true, batch_size: 20, offset: 0, instance: 'PRINCIPAL' }, error: null });
    const { result } = renderHook(() => useReparoAudios());

    await act(async () => { await result.current.conferir(0, 20); });

    expect(invoke).toHaveBeenCalledWith('recover-corrupted-audios', {
      body: { batch_size: 20, offset: 0, dry_run: true },
    });
    expect(result.current.resultado).toMatchObject({ modo: 'conferencia', lote: 20 });
    expect(result.current.erro).toBeNull();
  });

  it('reparar manda dry_run false', async () => {
    invoke.mockResolvedValue({ data: { recovered: 1, skipped: 19, failed: 0, batch_size: 20, offset: 20, next_offset: 40 }, error: null });
    const { result } = renderHook(() => useReparoAudios());

    await act(async () => { await result.current.reparar(20, 20); });

    expect(invoke).toHaveBeenCalledWith('recover-corrupted-audios', {
      body: { batch_size: 20, offset: 20, dry_run: false },
    });
    expect(result.current.resultado).toMatchObject({ modo: 'execucao', recuperados: 1, intactos: 19, proximoOffset: 40 });
  });

  it('403 da edge vira recusa na tela e nenhum resultado', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'forbidden', context: { status: 403 } } });
    const { result } = renderHook(() => useReparoAudios());

    await act(async () => { await result.current.conferir(0); });

    expect(result.current.resultado).toBeNull();
    expect(result.current.erro).toContain('administrador ou supervisor');
  });

  it('falha de rede não deixa resultado antigo na tela', async () => {
    invoke.mockResolvedValueOnce({ data: { dry_run: true, batch_size: 20, offset: 0 }, error: null });
    const { result } = renderHook(() => useReparoAudios());
    await act(async () => { await result.current.conferir(0); });
    expect(result.current.resultado).not.toBeNull();

    invoke.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { await result.current.conferir(0); });

    expect(result.current.resultado).toBeNull();
    expect(result.current.erro).toContain('servidor');
  });

  it('resposta fora do contrato avisa que nada foi alterado pela tela', async () => {
    invoke.mockResolvedValue({ data: { inesperado: true }, error: null });
    const { result } = renderHook(() => useReparoAudios());

    await act(async () => { await result.current.reparar(0); });

    expect(result.current.resultado).toBeNull();
    expect(result.current.erro).toContain('Nada foi alterado');
  });
});
