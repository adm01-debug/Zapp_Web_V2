/**
 * Trava de recarga no compositor VIVO. O monitor de versão recarrega a aba oculta em
 * silêncio quando sai deploy novo (`src/lib/deployment-update.ts`). O rascunho só é
 * gravado 500 ms depois da digitação e nunca durante a edição de uma mensagem já
 * enviada, então texto no campo precisa segurar a recarga. Antes, a trava existia só
 * no compositor sem consumidor (`ChatMessageInput.tsx`).
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useChatInputLogic } from '../useChatInputLogic';
import { haBloqueioRecarga } from '@/lib/reload-blockers';

vi.mock('@/lib/logger', () => {
  const loggerStub = { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() };
  return { log: loggerStub, logger: loggerStub, getLogger: () => loggerStub, createLogger: () => loggerStub };
});
vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/services/auth.service', () => ({
  AuthService: { getSession: vi.fn(async () => ({ user: { id: 'atendente' } })) },
}));

function montar(valorInicial: string) {
  const textarea = document.createElement('textarea');
  document.body.appendChild(textarea);
  const inputRef = { current: textarea } as React.RefObject<HTMLTextAreaElement>;
  const fileUploaderRef = { current: null } as React.RefObject<{ handleExternalFiles: (files: File[]) => void } | null>;
  return renderHook(
    ({ value }: { value: string }) =>
      useChatInputLogic({ inputValue: value, contactId: 'contato-x', editingMessage: null, inputRef, fileUploaderRef, onSend: vi.fn() }),
    { initialProps: { value: valorInicial } },
  );
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('useChatInputLogic — trava de recarga', () => {
  it('campo vazio ou só com espaços não bloqueia a recarga', () => {
    const { rerender, unmount } = montar('');
    expect(haBloqueioRecarga()).toBe(false);
    rerender({ value: '   ' });
    expect(haBloqueioRecarga()).toBe(false);
    unmount();
  });

  it('texto escrito bloqueia; esvaziar o campo libera', () => {
    const { rerender, unmount } = montar('');
    rerender({ value: 'Olá, tudo bem?' });
    expect(haBloqueioRecarga()).toBe(true);
    rerender({ value: 'Olá, tudo bem? Segue o orçamento' });
    expect(haBloqueioRecarga()).toBe(true);
    rerender({ value: '' });
    expect(haBloqueioRecarga()).toBe(false);
    unmount();
  });

  it('desmontar o compositor com texto libera o bloqueio', () => {
    const { unmount } = montar('mensagem pela metade');
    expect(haBloqueioRecarga()).toBe(true);
    unmount();
    expect(haBloqueioRecarga()).toBe(false);
  });
});
