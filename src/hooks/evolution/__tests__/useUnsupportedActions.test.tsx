import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetUnsupportedForTests, markUnsupported, useIsUnsupported } from '../useUnsupportedActions';

const CHAVE = 'zapp:evolution-acoes-nao-suportadas';

beforeEach(() => {
  sessionStorage.clear();
  __resetUnsupportedForTests();
});

describe('useUnsupportedActions', () => {
  it('começa falso e vira verdadeiro só para a ação marcada, em todos os leitores', () => {
    const a = renderHook(() => useIsUnsupported('toggle-ephemeral'));
    const b = renderHook(() => useIsUnsupported('toggle-ephemeral'));
    const outra = renderHook(() => useIsUnsupported('send-template'));
    expect(a.result.current).toBe(false);

    act(() => { markUnsupported('toggle-ephemeral'); });

    expect(a.result.current).toBe(true);
    expect(b.result.current).toBe(true);
    expect(outra.result.current).toBe(false);
  });

  it('guarda na sessão da aba e relê depois de recarregar', () => {
    markUnsupported('set-presence');
    markUnsupported('set-presence');
    expect(JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]')).toEqual(['set-presence']);

    __resetUnsupportedForTests(); // simula recarregar a página
    expect(renderHook(() => useIsUnsupported('set-presence')).result.current).toBe(true);
  });

  it('valor corrompido ou desconhecido na sessão é ignorado', () => {
    sessionStorage.setItem(CHAVE, '{quebrado');
    expect(renderHook(() => useIsUnsupported('invite-info')).result.current).toBe(false);

    sessionStorage.setItem(CHAVE, JSON.stringify(['outra-coisa', 'invite-info']));
    __resetUnsupportedForTests();
    expect(renderHook(() => useIsUnsupported('invite-info')).result.current).toBe(true);
  });
});
