/**
 * Selo honesto quando NENHUM provedor de transcricao tem credencial utilizavel.
 *
 * Producao 14/11 -> 02/12: 5.331 chamadas de `ai-transcribe-audio`, 100% HTTP 401
 * nos dois provedores (ElevenLabs e o fallback OpenRouter), zero transcricoes.
 * A Edge passou a gravar o estado TERMINAL `unavailable` nesse caso, para o
 * webhook parar de reivindicar a mesma mensagem e pagar a chamada recusada de
 * novo (~600 por dia).
 *
 * O defeito desta tela: o `switch` do selo cobria `processing`/`completed`/
 * `failed` e caia no `default: return null`. Com `unavailable` o operador via o
 * audio SEM selo nenhum — pior que "Falhou", porque nao dizia nada. E o selo de
 * `failed` e um BOTAO ("Tentar novamente"), que aqui so gastaria outra chamada
 * recusada: o estado terminal nao pode ser oferecido como tentavel.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const { invokeMock, fromMock } = vi.hoisted(() => ({ invokeMock: vi.fn(), fromMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() })),
    removeChannel: vi.fn(),
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn(() => Promise.resolve({ data: { signedUrl: 'https://test.com/audio.webm' } })),
      })),
    },
    functions: { invoke: invokeMock },
    from: fromMock,
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), info: vi.fn(), debug: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: {
        div: React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
          const { whileHover, whileTap, initial, animate, exit, transition, variants, ...rest } = props;
          void whileHover; void whileTap; void initial; void animate; void exit; void transition; void variants;
          return React.createElement('div', { ...rest, ref });
        }),
      },
      AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
      useReducedMotion: vi.fn(() => null),
  };
});

import { AudioMessagePlayer } from '../AudioMessagePlayer';
import { supabase } from '@/integrations/supabase/client';

const props = { audioUrl: 'https://test.com/audio.webm', messageId: 'msg-1', isSent: false };

describe('selo de transcricao indisponivel (credencial recusada nos dois provedores)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue({
      update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
    });
  });

  it('mostra "Transcricao indisponivel" em vez de nenhum selo', async () => {
    render(<AudioMessagePlayer {...props} transcriptionStatus="unavailable" />);
    // Antes: `default: return null` — nada aparecia.
    expect(await screen.findByText('Transcrição indisponível')).toBeInTheDocument();
  });

  it('audio barrado pelo provedor tem selo proprio, sem botao de repetir', async () => {
    render(<AudioMessagePlayer {...props} transcriptionStatus="rejected" />);
    expect(await screen.findByText('Áudio não aceito para transcrição')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tentar transcrever novamente/i })).toBeNull();
  });

  it('o selo NAO e um botao: tentar de novo so gastaria outra chamada recusada', async () => {
    render(<AudioMessagePlayer {...props} transcriptionStatus="unavailable" />);
    await screen.findByText('Transcrição indisponível');
    expect(screen.queryByRole('button', { name: /Tentar transcrever novamente/i })).toBeNull();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('`failed` continua oferecendo nova tentativa (falha que vale repetir)', async () => {
    render(<AudioMessagePlayer {...props} transcriptionStatus="failed" />);
    expect(
      await screen.findByRole('button', { name: /Tentar transcrever novamente/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Transcrição indisponível')).toBeNull();
  });
});
