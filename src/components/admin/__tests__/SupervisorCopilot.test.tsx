import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SupervisorCopilot } from '../SupervisorCopilot';
import { supabase } from '@/integrations/supabase/client';

/**
 * IA-117 — a resposta gerencial tem de ser reproduzível: o contexto enviado ao
 * modelo identifica a consulta, o período, a amostra e o que NÃO foi medido.
 */
vi.mock('@/integrations/supabase/client', () => {
  const makeBuilder = (result: unknown) => {
    const self: Record<string, unknown> = {};
    self.select = () => self;
    self.eq = () => self;
    self.gte = () => self;
    self.limit = () => self;
    self.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return self;
  };

  return {
    supabase: {
      from: vi.fn((table: string) => {
        if (table === 'queues') return makeBuilder({ data: [{ id: 'q1', name: 'Vendas' }], error: null });
        if (table === 'profiles') return makeBuilder({ data: [{ id: 'p1', name: 'Ana', role: 'agent', is_active: true }], error: null });
        return makeBuilder({ count: 42, error: null });
      }),
      rpc: vi.fn(),
      functions: { invoke: vi.fn().mockResolvedValue({ data: { content: 'ok' }, error: null }) },
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    },
  };
});

const FILA = { id: 'q1', name: 'Vendas', color: null, waiting: 3, inProgress: 2, slaBreaches: 1, slaWarnings: null, avgWaitTime: 12 };
const AGENTE = { id: 'p1', name: 'Ana', avatar: '', maxChats: 5, activeChats: 2, resolvedToday: 4, avgResponseTime: 90, satisfaction: null };

type RpcResult = { data: unknown; error: unknown };
function mockRpc(byFn: Record<string, RpcResult>) {
  vi.mocked(supabase.rpc).mockImplementation(((fn: string) =>
    Promise.resolve(byFn[fn] ?? { data: null, error: { message: 'desconhecida' } })) as never);
}

async function contextoEnviado(pergunta = 'Quais filas estão em risco de SLA?'): Promise<string> {
  render(<SupervisorCopilot />);
  fireEvent.click(screen.getByText(pergunta));
  await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledTimes(1));
  const corpo = vi.mocked(supabase.functions.invoke).mock.calls[0][1]?.body as { messages: Array<{ content: string }> };
  return corpo.messages[0].content;
}

describe('SupervisorCopilot (IA-117)', () => {
  beforeEach(() => {
    vi.mocked(supabase.functions.invoke).mockClear();
    mockRpc({
      warroom_queue_stats: { data: [FILA], error: null },
      warroom_agent_today: { data: [AGENTE], error: null },
    });
  });

  it('envia um contexto gerencial reproduzível (consulta, período, amostra e lacunas)', async () => {
    render(<SupervisorCopilot />);

    fireEvent.click(screen.getByText('Quais filas estão em risco de SLA?'));

    await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledTimes(1));

    const chamada = vi.mocked(supabase.functions.invoke).mock.calls[0];
    const corpo = chamada[1]?.body as { messages: Array<{ role: string; content: string }> };
    const sistema = corpo.messages[0].content;

    expect(sistema).toContain('Consulta gerencial (base reproduzível)');
    expect(sistema).toContain('Período: últimas 24h');
    expect(sistema).toContain('Amostra: 1 fila(s), 1 agente(s) ativo(s)');
    expect(sistema).toContain('Mensagens no período: 42');
    expect(sistema).toContain('Vendas');
    expect(sistema).toContain('Não medido nesta consulta');
    expect(sistema).toContain('não estime nem invente');
  });

  it('IA-118: declara "hoje" (dia em São Paulo) separado das últimas 24h', async () => {
    const sistema = await contextoEnviado();

    expect(sistema).toContain('Período: últimas 24h');
    expect(sistema).toContain('Período "hoje": Hoje (desde 00:00 de São Paulo');
    expect(sistema).toContain('fuso America/Sao_Paulo');
    expect(sistema).toContain('Mensagens hoje: 42');
    expect(sistema).toContain('Se a pergunta disser "hoje", use o recorte "hoje"');
  });

  it('A5/IA-117: leva SLA, backlog e espera por fila e o desempenho por agente ao contexto', async () => {
    const sistema = await contextoEnviado();

    expect(sistema).toContain('Filas (estado atual');
    expect(sistema).toContain('Vendas: aguardando 3, em atendimento 2, SLA de 1ª resposta estourado 1');
    expect(sistema).toContain('em risco de SLA (≥80% do prazo) não medido');
    expect(sistema).toContain('espera média 12 min');
    expect(sistema).toContain('Agentes (dia corrente, fuso America/Sao_Paulo');
    expect(sistema).toContain('Ana: conversas abertas 2/5, resolvidas hoje 4, mediana da 1ª resposta 90 s, CSAT não medido');
    // O que foi medido sai da lista de lacunas; o que segue sem fonte continua nela.
    expect(sistema).not.toContain('SLA, backlog e tempo de espera por fila');
    expect(sistema).not.toContain('backlog e desempenho por agente');
    expect(sistema).toContain('motivos de encerramento');
    expect(sistema).toContain('sem resposta há mais de 1h');
  });

  it('A5/IA-117: erro da RPC vira "não medido" e não derruba a pergunta', async () => {
    mockRpc({
      warroom_queue_stats: { data: null, error: { message: 'permission denied' } },
      warroom_agent_today: { data: null, error: { message: 'timeout' } },
    });
    const sistema = await contextoEnviado();

    expect(sistema).toContain('Não medido nesta consulta: SLA, backlog e tempo de espera por fila, backlog e desempenho por agente');
    expect(sistema).not.toContain('aguardando');
    expect(sistema).not.toContain('conversas abertas');
  });

  it('A5/IA-117: lista vazia (guard sem permissão devolve []) não vira zero', async () => {
    mockRpc({
      warroom_queue_stats: { data: [], error: null },
      warroom_agent_today: { data: [], error: null },
    });
    const sistema = await contextoEnviado();

    expect(sistema).toContain('SLA, backlog e tempo de espera por fila');
    expect(sistema).toContain('backlog e desempenho por agente');
    expect(sistema).not.toContain('aguardando 0');
  });
});
