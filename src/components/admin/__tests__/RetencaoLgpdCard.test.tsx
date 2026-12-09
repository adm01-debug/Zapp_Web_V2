import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock no LIMITE (cliente Supabase): o card e o hook reais rodam; só a leitura de
// `talkx_settings` é controlada pelo teste.
const { mockFrom, mockIn } = vi.hoisted(() => ({ mockFrom: vi.fn(), mockIn: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mockFrom },
}));

import { RetencaoLgpdCard } from '../RetencaoLgpdCard';
import type { TarefaAgendada } from '../useTarefasAgendadas';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

function tarefa(jobname: string, active = true): TarefaAgendada {
  return {
    jobname,
    schedule: '17 4 * * *',
    active,
    last_status: null,
    last_run_at: null,
    last_return_message: null,
    permitido: false,
    runs_24h: null,
    failures_24h: null,
    failures_7d: null,
    last_failure_at: null,
    last_failure_message: null,
  };
}

const PARA_SEMPRE = [
  { key: 'retention_days_contacts', value: 36500 },
  { key: 'retention_days_messages', value: 36500 },
];

function resolverConfig(linhas: unknown[]) {
  mockIn.mockResolvedValueOnce({ data: linhas, error: null });
}

describe('RetencaoLgpdCard — status somente leitura do expurgo por prazo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({ select: () => ({ in: mockIn }) });
  });

  it('anuncia o carregamento enquanto a consulta não respondeu', () => {
    mockIn.mockReturnValue(new Promise(() => {}));
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    expect(screen.getByRole('status')).toHaveTextContent('Carregando retenção de dados…');
  });

  it('lê só as duas chaves de prazo em talkx_settings', async () => {
    resolverConfig(PARA_SEMPRE);
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    await screen.findByText('Desligado');
    expect(mockFrom).toHaveBeenCalledWith('talkx_settings');
    expect(mockIn).toHaveBeenCalledWith('key', ['retention_days_contacts', 'retention_days_messages']);
  });

  it('mostra Desligado quando o prazo é 36500 dias e não há job de expurgo', async () => {
    resolverConfig(PARA_SEMPRE);
    render(<RetencaoLgpdCard tarefas={[tarefa('lgpd-purge-ai-rate-limit')]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Desligado')).toBeInTheDocument();
    expect(screen.getAllByText('Guardado para sempre')).toHaveLength(2);
    expect(screen.getByText(/Histórico guardado para sempre por decisão do dono em 06\/12\/2026/)).toBeInTheDocument();
  });

  it('aceita o prazo gravado como texto no jsonb', async () => {
    resolverConfig([
      { key: 'retention_days_contacts', value: '36500' },
      { key: 'retention_days_messages', value: '36500' },
    ]);
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Desligado')).toBeInTheDocument();
  });

  it('mostra Ligado quando existe job de expurgo por prazo ativo', async () => {
    resolverConfig(PARA_SEMPRE);
    render(<RetencaoLgpdCard tarefas={[tarefa('lgpd-purge-mensagens')]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Ligado')).toBeInTheDocument();
    expect(screen.queryByText('Desligado')).not.toBeInTheDocument();
  });

  it('job de expurgo pausado não conta como ligado', async () => {
    resolverConfig(PARA_SEMPRE);
    render(<RetencaoLgpdCard tarefas={[tarefa('lgpd-purge-mensagens', false)]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Desligado')).toBeInTheDocument();
  });

  it('mostra Ligado quando o prazo é menor que 36500 dias', async () => {
    resolverConfig([
      { key: 'retention_days_contacts', value: 730 },
      { key: 'retention_days_messages', value: 36500 },
    ]);
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Ligado')).toBeInTheDocument();
    expect(screen.getByText('730 dias')).toBeInTheDocument();
  });

  it('prazo ausente aparece como não configurado e não afirma Desligado', async () => {
    resolverConfig([{ key: 'retention_days_messages', value: 36500 }]);
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Prazo não configurado')).toBeInTheDocument();
    expect(screen.getByText('Não confirmado')).toBeInTheDocument();
    expect(screen.queryByText('Desligado')).not.toBeInTheDocument();
  });

  it('erro de consulta mostra mensagem genérica sem nome de tabela', async () => {
    mockIn.mockResolvedValueOnce({ data: null, error: new Error('permission denied for table talkx_settings') });
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível consultar a retenção de dados. Tente novamente.');
    expect(alerta).not.toHaveTextContent('talkx_settings');
  });

  it('não oferece botão nem interruptor de ação', async () => {
    resolverConfig(PARA_SEMPRE);
    render(<RetencaoLgpdCard tarefas={[]} />, { wrapper: TestQueryWrapper });
    await screen.findByText('Desligado');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
