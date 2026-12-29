import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { montarAtivos, montarVozes, mensagemDaEdge } from '@/hooks/integrations/useMultiplixVoices';

/**
 * A edge `multiplix-voices` (F64/F65) estava inteira e nenhuma tela a chamava: o operador não
 * conseguia nem ver para quais vozes tem permissão. O que o teste protege: (1) sem voz
 * liberada a tela diz para pedir liberação, em vez de parecer quebrada; (2) áudio invalidado
 * não oferece "Ouvir", porque assinar ele é recusado pela edge de propósito; (3) a recusa da
 * edge chega ao operador com o motivo, não como "non-2xx".
 */

const estado = vi.hoisted(() => ({
  vozes: [] as unknown[],
  ativos: [] as unknown[],
  loading: false,
  isError: false,
  erro: null as string | null,
  assinarAtivo: vi.fn(),
}));

vi.mock('@/hooks/integrations/useMultiplixVoices', async (importActual) => {
  const real = await importActual<typeof import('@/hooks/integrations/useMultiplixVoices')>();
  return {
    ...real,
    useMultiplixVoices: () => ({
      ...estado,
      refetch: vi.fn(),
      isRefetching: false,
      assinando: false,
    }),
  };
});

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { MultiplixVoicesPanel } = await import('../MultiplixVoicesPanel');

function painel() {
  return document.querySelector('[data-multiplix-voices]');
}

beforeEach(() => {
  estado.vozes = [];
  estado.ativos = [];
  estado.loading = false;
  estado.isError = false;
  estado.erro = null;
  estado.assinarAtivo = vi.fn().mockResolvedValue('https://exemplo/audio.mp3');
});

describe('MultiplixVoicesPanel', () => {
  it('mostra o estado de carregamento', () => {
    estado.loading = true;
    render(<MultiplixVoicesPanel />);
    expect(painel()?.getAttribute('data-multiplix-voices')).toBe('carregando');
  });

  it('mostra a recusa da edge sem fingir que não há voz', () => {
    estado.isError = true;
    estado.erro = 'Voz sem autorização para este usuário';
    render(<MultiplixVoicesPanel />);
    expect(painel()?.getAttribute('data-multiplix-voices')).toBe('falha');
    expect(screen.getByText(/Voz sem autorização/)).toBeInTheDocument();
  });

  it('sem voz liberada, manda pedir a liberação', () => {
    render(<MultiplixVoicesPanel />);
    expect(painel()?.getAttribute('data-multiplix-voices')).toBe('vazio');
    expect(screen.getByText(/Peça a liberação a um administrador/)).toBeInTheDocument();
  });

  it('lista a voz liberada e assina o áudio ao ouvir', async () => {
    estado.vozes = [{ voiceId: 'v1', titular: 'Locutora padrão', origem: 'elevenlabs' }];
    estado.ativos = [
      { id: 'a1', voiceId: 'v1', modelo: 'eleven_v2', caracteres: 120, duracaoMs: 9000, invalidado: false, criadoEm: null },
    ];
    render(<MultiplixVoicesPanel />);

    expect(painel()?.getAttribute('data-multiplix-voices')).toBe('dados');
    expect(screen.getByText('Locutora padrão')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ouvir/ }));
    await waitFor(() => {
      expect(estado.assinarAtivo).toHaveBeenCalledWith('a1');
    });
  });

  it('áudio invalidado não oferece ouvir', () => {
    estado.ativos = [
      { id: 'a1', voiceId: 'v1', modelo: null, caracteres: null, duracaoMs: null, invalidado: true, criadoEm: null },
    ];
    render(<MultiplixVoicesPanel />);
    expect(document.querySelectorAll('[data-ativo="invalidado"]')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Ouvir/ })).toBeNull();
    expect(screen.getByText('precisa gerar de novo')).toBeInTheDocument();
  });
});

describe('contrato da edge de vozes', () => {
  it('monta só as vozes com identificação', () => {
    const vozes = montarVozes({
      voices: [
        { voice_id: 'v1', titular: 'Locutora', origem: 'elevenlabs' },
        { titular: 'sem id' },
        { voice_id: 'v2' },
      ],
    });
    expect(vozes).toEqual([
      { voiceId: 'v1', titular: 'Locutora', origem: 'elevenlabs' },
      { voiceId: 'v2', titular: 'v2', origem: null },
    ]);
  });

  it('marca invalidado pela data, não pela ausência de campo', () => {
    const ativos = montarAtivos([
      { id: 'a1', voice_id: 'v1', invalidated_at: '2026-12-01T00:00:00Z', created_at: null },
      { id: 'a2', voice_id: 'v1', invalidated_at: null, created_at: null },
    ]);
    expect(ativos.map((ativo) => ativo.invalidado)).toEqual([true, false]);
  });

  it('traduz o ativo invalidado em instrução, não em código', async () => {
    const erro = {
      context: { text: () => Promise.resolve(JSON.stringify({ error: 'multiplix_voice_asset_invalidated' })) },
    };
    await expect(mensagemDaEdge(erro)).resolves.toMatch(/gerar de novo/);
  });

  it('devolve o motivo que a edge mandou quando é legível', async () => {
    const erro = {
      context: { text: () => Promise.resolve(JSON.stringify({ error: 'Voz sem autorização para este usuário' })) },
    };
    await expect(mensagemDaEdge(erro)).resolves.toBe('Voz sem autorização para este usuário');
  });
});
