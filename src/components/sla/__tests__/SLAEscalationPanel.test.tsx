/**
 * Painel de escalonamento (SLA-ESC) — estados e ações.
 *
 * O hook é dublado; o que se prova aqui é a tela: carregando ≠ erro ≠ vazio, a faixa
 * aparece com o rótulo em português, o botão de varredura só existe para supervisão e
 * chama a mesma função do cron.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SlaViolation } from '@/hooks/sla/useSlaViolations';

const estado = {
  data: [] as SlaViolation[],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  isFetching: false,
};
let supervisor = true;
const rpc = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@/hooks/sla/useSlaViolations', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/sla/useSlaViolations')>();
  return { ...real, useSlaViolations: () => estado };
});

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isSupervisor: supervisor, isAdmin: supervisor, roles: [] }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

vi.mock('sonner', () => ({
  toast: { success: (m: string) => toastSuccess(m), error: (m: string) => toastError(m) },
}));

import { SLAEscalationPanel } from '../SLAEscalationPanel';

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SLAEscalationPanel />
    </QueryClientProvider>,
  );
}

const violacao = (extra: Partial<SlaViolation> = {}): SlaViolation => ({
  id: 'v1',
  contactId: 'c1',
  contactName: 'Ana Souza',
  contactPhone: null,
  queueId: 'q1',
  queueName: 'Suporte',
  assignedTo: null,
  assignedName: null,
  violationType: 'first_response',
  escalationPct: 300,
  targetMinutes: 10,
  elapsedMinutes: 31,
  detectedAt: '2026-11-29T10:00:00.000Z',
  notifiedAt: null,
  ...extra,
});

beforeEach(() => {
  rpc.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
  estado.data = [];
  estado.isLoading = false;
  estado.isError = false;
  estado.isFetching = false;
  estado.refetch.mockClear();
  supervisor = true;
});

describe('SLAEscalationPanel', () => {
  it('mostra o estado vazio quando não há atendimento fora do prazo', () => {
    montar();
    expect(screen.getByText(/Nenhum atendimento fora do prazo/i)).toBeInTheDocument();
  });

  it('mostra os esqueletos enquanto carrega', () => {
    estado.isLoading = true;
    montar();
    // Enquanto há requisição em voo a lista não pode aparecer como se estivesse vazia.
    expect(screen.getByRole('status', { name: /Carregando escalonamentos/i })).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum atendimento fora do prazo/i)).not.toBeInTheDocument();
  });

  it('mostra erro com opção de tentar de novo', () => {
    estado.isError = true;
    montar();
    expect(screen.getByText(/Não foi possível carregar os escalonamentos/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/i }));
    expect(estado.refetch).toHaveBeenCalled();
  });

  it('lista a violação com faixa em português, prazo e decorrido', () => {
    estado.data = [violacao()];
    montar();
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    expect(screen.getByText(/Grave · 300%/)).toBeInTheDocument();
    expect(screen.getByText(/prazo 10 min/)).toBeInTheDocument();
    expect(screen.getByText(/decorrido 0h31/)).toBeInTheDocument();
    expect(screen.getByText(/Suporte/)).toBeInTheDocument();
    expect(screen.getByText(/sem responsável/)).toBeInTheDocument();
  });

  it('distingue faixa já avisada de faixa aguardando aviso', () => {
    estado.data = [
      violacao({ id: 'v1', notifiedAt: '2026-11-29T10:05:00.000Z' }),
      violacao({ id: 'v2', contactName: 'Bruno Lima', notifiedAt: null }),
    ];
    montar();
    expect(screen.getByText(/avisado /)).toBeInTheDocument();
    expect(screen.getByText(/aguardando aviso/)).toBeInTheDocument();
  });

  it('mostra que o aviso ainda não saiu quando notifiedAt é nulo', () => {
    estado.data = [violacao({ notifiedAt: null })];
    montar();
    expect(screen.getByText(/aguardando aviso/i)).toBeInTheDocument();
  });

  it('mostra o horário do aviso quando notifiedAt existe', () => {
    estado.data = [violacao({ notifiedAt: '2026-11-29T10:05:00.000Z' })];
    montar();
    expect(screen.getByText(/avisado \d{2}:\d{2}/)).toBeInTheDocument();
  });

  it('conta quantas estão em situação grave no cabeçalho', () => {
    estado.data = [violacao(), violacao({ id: 'v2', escalationPct: 200 })];
    montar();
    expect(screen.getByText(/1 em situação grave/)).toBeInTheDocument();
  });

  it('só a supervisão vê o botão de varredura manual', () => {
    estado.data = [violacao()];
    supervisor = false;
    montar();
    expect(screen.queryByRole('button', { name: /Rodar varredura/i })).not.toBeInTheDocument();
    cleanup();
    supervisor = true;
    montar();
    expect(screen.getByRole('button', { name: /Rodar varredura/i })).toBeInTheDocument();
  });

  it('a varredura manual chama check_sla_violations e relata o resultado', async () => {
    rpc.mockResolvedValue({ data: 2, error: null });
    estado.data = [violacao()];
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Rodar varredura/i }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('check_sla_violations'));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/2 novos escalonamentos/i)));
  });

  it('erro na varredura vira aviso, não silêncio', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'negado' } });
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Rodar varredura/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
