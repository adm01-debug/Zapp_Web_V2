/**
 * F76 — a mensagem do Multiplix usa o editor com contador × teto do backend do
 * Multiplix (65.536: edge `multiplix-dispatch`, RPC `multiplix_create_draft` e
 * adaptador Evolution GO) e aviso de variável desconhecida AO DIGITAR. Vermelho
 * antes: era um `<Textarea>` cru e o placeholder errado só aparecia no envio.
 * O 4096 é do Talk X e não vale aqui.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// F60/F75: os blocos com dados proprios (conexao de envio e publicos salvos) tem
// teste proprio; aqui ficam de fora para nao exigir rede/QueryClient.
// EVO-2: a pressão de contato consulta o servidor (React Query). Estes casos
// montam a view sem provider; a empresa não está acionada, então a lista vazia
// é a resposta — e o alerta não aparece.
vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

vi.mock('@/components/multiplix/MultiplixConnectionPicker', () => ({ MultiplixConnectionPicker: () => null }));
vi.mock('@/components/multiplix/MultiplixSavedAudiences', () => ({ MultiplixSavedAudiences: () => null }));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number; estimateSize: (i: number) => number }) => {
    const size = options.estimateSize(0);
    const visible = Math.min(options.count, 25);
    return {
      getTotalSize: () => options.count * size,
      getVirtualItems: () =>
        Array.from({ length: visible }, (_, index) => ({
          index, size, start: index * size, end: (index + 1) * size, key: index, lane: 0,
        })),
      measure: () => {},
      measureElement: () => {},
    };
  },
}));

const h = vi.hoisted(() => ({
  rows: [
    {
      company_id: 'c1',
      company_name: 'Empresa A',
      ramo_atividade: 'Comércio',
      uf: 'SP',
      destino_e164: '+5511999999999',
      destino_origem: 'contato_pessoa',
      motivo_inclusao: 'cliente',
    },
    {
      company_id: 'c2',
      company_name: 'Empresa B',
      ramo_atividade: 'Indústria',
      uf: 'MG',
      destino_e164: null,
      destino_origem: 'sem_destino',
      motivo_inclusao: 'fornecedor',
    },
  ],
  searchMutate: vi.fn(),
  createDispatch: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  useMultiplixDispatchesList: () => ({ data: [], refetch: h.refetch }),
  useCreateMultiplixDispatch: () => ({ mutateAsync: h.createDispatch, isPending: false }),
}));

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: [], isLoading: false }),
  useMultiplixUfs: () => ({ data: [], isLoading: false }),
  useMultiplixSearch: () => ({
    mutate: (_vars: unknown, opts?: { onSuccess?: (rows: unknown) => void }) => {
      h.searchMutate(_vars);
      opts?.onSuccess?.(h.rows);
    },
    isPending: false,
    isError: false,
    error: null,
  }),
  useMultiplixCount: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
  MultiplixOverLimitError: class MultiplixOverLimitError extends Error {
    count = 0;
    limit: number | null = null;
  },
}));

vi.mock('@/components/multiplix/MultiplixMonitor', () => ({
  MultiplixMonitor: ({ dispatchId, onBack }: { dispatchId: string; onBack: () => void }) => (
    <div data-testid="monitor">
      monitor:{dispatchId}
      <button type="button" onClick={onBack}>Voltar</button>
    </div>
  ),
}));

import MultiplixView from '@/components/multiplix/MultiplixView';

async function selecionarEmpresaA() {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
}

function escrever(valor: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Mensagem' }), { target: { value: valor } });
}

describe('MultiplixView — contador e validação da mensagem (F76)', () => {
  beforeEach(() => {
    h.createDispatch.mockReset();
    h.searchMutate.mockReset();
  });

  it('avisa variável desconhecida ao digitar', () => {
    render(<MultiplixView />);
    escrever('Olá {{empresaa}}');

    expect(screen.getByText('Variáveis desconhecidas: {{empresaa}}')).toHaveAttribute('role', 'status');
  });

  it('não acusa as variáveis que o envio resolve (empresa, saudação, data)', () => {
    render(<MultiplixView />);
    escrever('{{empresa}} {{saudacao}} {{data}} {{data_atual}}');

    expect(screen.queryByText(/Variáveis desconhecidas/)).not.toBeInTheDocument();
  });

  it('mostra o contador e bloqueia salvar acima de 65536 caracteres (não 4096)', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    escrever('x'.repeat(4097));
    expect(screen.getByText('4097/65536')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar rascunho$/i })).toBeEnabled();

    escrever('x'.repeat(65_536));
    expect(screen.getByText('65536/65536')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar rascunho$/i })).toBeEnabled();

    escrever('x'.repeat(65_537));
    expect(screen.getByText('65537/65536 · 1 acima do limite')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar rascunho$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^salvar e iniciar agora$/i })).toBeDisabled();
  });

  it('botão e contador usam a mesma base (sem trim): espaço final conta nos dois', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    escrever(`${'x'.repeat(65_536)} `);
    expect(screen.getByText('65537/65536 · 1 acima do limite')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar rascunho$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^salvar e iniciar agora$/i })).toBeDisabled();
  });

  it('os chips continuam acrescentando os tokens separados por espaço', () => {
    render(<MultiplixView />);
    fireEvent.click(screen.getByRole('button', { name: 'inserir a empresa na mensagem' }));
    fireEvent.click(screen.getByRole('button', { name: 'inserir a saudação na mensagem' }));

    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toHaveValue('{{empresa}} {{saudacao}}');
  });
});
