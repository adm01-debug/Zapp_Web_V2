/**
 * F76 (TL-010) — o teto da conexão escolhida também trava o disparo.
 * Antes, o texto acima do `max_chars` da conexão passava pelo botão e os
 * destinatários caíam como 'skipped' no envio (`multiplix-send/index.ts:745-757`).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const escolhida = vi.hoisted(() => ({ id: null as string | null }));

vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => ({
    data: [{ id: 'conn1', name: 'Principal', capabilities: { max_chars: 1024 } }],
    isLoading: false,
    isError: false,
  }),
}));

// Picker real: é ele quem decide qual conexão está escolhida.
vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  useMultiplixDispatchesList: () => ({ data: [], refetch: vi.fn() }),
  useCreateMultiplixDispatch: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: [], isLoading: false }),
  useMultiplixUfs: () => ({ data: [], isLoading: false }),
  useMultiplixSearch: () => ({
    mutate: (_v: unknown, opts?: { onSuccess?: (rows: unknown) => void }) => {
      opts?.onSuccess?.([
        { company_id: 'c1', company_name: 'Empresa A', ramo_atividade: 'Comércio', uf: 'SP', destino_e164: '+5511999999999', destino_origem: 'contato_pessoa', motivo_inclusao: 'cliente' },
      ]);
    },
    isPending: false,
    isError: false,
    error: null,
  }),
  useMultiplixCount: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
  MultiplixOverLimitError: class extends Error { count = 0; limit = null; },
}));

vi.mock('@/components/multiplix/MultiplixConnectionPicker', () => ({
  MultiplixConnectionPicker: ({ onChange }: { onChange: (id: string | null) => void }) => (
    <button type="button" onClick={() => onChange('conn1')}>escolher-principal</button>
  ),
}));

vi.mock('@/components/multiplix/MultiplixMonitor', () => ({ MultiplixMonitor: () => null }));
vi.mock('@/components/multiplix/MultiplixSavedAudiences', () => ({ MultiplixSavedAudiences: () => null }));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (o: { count: number; estimateSize: (i: number) => number }) => {
    const size = o.estimateSize(0);
    const visible = Math.min(o.count, 25);
    return {
      getTotalSize: () => o.count * size,
      getVirtualItems: () => Array.from({ length: visible }, (_, index) => ({ index, size, start: index * size, end: (index + 1) * size, key: index, lane: 0 })),
      measure: () => {}, measureElement: () => {},
    };
  },
}));

vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

import MultiplixView from '@/components/multiplix/MultiplixView';
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


async function selecionarEmpresaA() {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
}

function escrever(valor: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Mensagem' }), { target: { value: valor } });
}

const salvar = () => screen.getByRole('button', { name: /^salvar rascunho$/i });

/** O Radix Select nao abre de forma confiavel no jsdom: o picker e trocado por um botao. */
function escolherPrincipal() {
  fireEvent.click(screen.getByRole('button', { name: 'escolher-principal' }));
}


describe('MultiplixView — teto da conexão escolhida trava o disparo', () => {
  beforeEach(() => { escolhida.id = null; });

  it('acima do max_chars da conexão o Salvar fica desabilitado e o contador usa o teto', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();
    await escolherPrincipal();

    escrever('x'.repeat(1024));
    expect(salvar()).toBeEnabled();

    escrever('x'.repeat(1025));
    expect(salvar()).toBeDisabled();
    expect(screen.getByText(/1025\/1024/)).toBeInTheDocument();
  });

  it('espaços no fim entram no teto da conexão, igual ao botão', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();
    await escolherPrincipal();

    // 1024 caracteres + 10 espaços: o contador do editor mostra os mesmos 1034 que
    // travam o botão (antes o seletor contava "1024" e dizia que cabia).
    escrever(`${'x'.repeat(1024)}${' '.repeat(10)}`);
    expect(salvar()).toBeDisabled();
    const contador = screen.getByText(/acima do limite/);
    expect(contador.textContent?.replace(/\s/g, '')).toContain('1034/1024');
  });

  it('sem conexão escolhida vale o limite global de 65536', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    escrever('x'.repeat(2000));
    expect(salvar()).toBeEnabled();
    expect(screen.getByText('2000/65536')).toBeInTheDocument();
  });
});