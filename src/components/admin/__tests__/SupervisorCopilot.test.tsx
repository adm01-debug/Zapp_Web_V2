import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SupervisorCopilot } from '../SupervisorCopilot';
import { supabase } from '@/integrations/supabase/client';
import { appDayStart } from '@/lib/localDay';

/** Filtros `.gte` recebidos pela tabela `messages` e o resultado devolvido para cada `since`. */
const mensagens = vi.hoisted(() => ({
  gte: [] as Array<{ column: string; value: string }>,
  resultado: (_since: string, _lte?: string | null): unknown => ({ count: 42, error: null }),
}));

/**
 * IA-117 — a resposta gerencial tem de ser reproduzível: o contexto enviado ao
 * modelo identifica a consulta, o período, a amostra e o que NÃO foi medido.
 */
vi.mock('@/integrations/supabase/client', () => {
  const makeBuilder = (result: unknown, onGte?: (column: string, value: string) => void) => {
    const self: Record<string, unknown> = {};
    let since: string | null = null;
    let lteValue: string | null = null;
    self.select = () => self;
    self.eq = () => self;
    self.gte = (column: string, value: string) => {
      since = value;
      onGte?.(column, value);
      return self;
    };
    // IA-118 — o recorte de expediente fecha a janela com `.lte` (até o fechamento).
    self.lte = (_column: string, value: string) => {
      lteValue = value;
      return self;
    };
    self.limit = () => self;
    self.then = (resolve: (value: unknown) => unknown) =>
      Promise.resolve(onGte && since !== null ? mensagens.resultado(since, lteValue) : result).then(resolve);
    return self;
  };

  return {
    supabase: {
      from: vi.fn((table: string) => {
        if (table === 'queues') return makeBuilder({ data: [{ id: 'q1', name: 'Vendas' }], error: null });
        if (table === 'profiles') return makeBuilder({ data: [{ id: 'p1', name: 'Ana', role: 'agent', is_active: true }], error: null });
        return makeBuilder({ count: 42, error: null }, (column, value) => mensagens.gte.push({ column, value }));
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
  (supabase.rpc as unknown as Mock).mockImplementation((fn: string) =>
    Promise.resolve(byFn[fn] ?? { data: null, error: { message: 'desconhecida' } }));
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
    mensagens.gte = [];
    mensagens.resultado = () => ({ count: 42, error: null });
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

  describe('IA-118: recorte "hoje" (dia em São Paulo) separado das últimas 24h', () => {
    // 01/12/2026 12:30 em São Paulo: "hoje" começa às 03:00Z e as 24h às 15:30Z do dia anterior.
    const AGORA = new Date('2026-12-01T15:30:00.000Z');
    const INICIO_HOJE = appDayStart(0, AGORA).toISOString();
    const INICIO_24H = new Date(AGORA.getTime() - 86_400_000).toISOString();

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(AGORA);
    });
    afterEach(() => vi.useRealTimers());

    it('conta "hoje" desde 00:00 de São Paulo e as 24h pela janela móvel, cada uma com o próprio número', async () => {
      expect(INICIO_HOJE).toBe('2026-12-01T03:00:00.000Z');
      mensagens.resultado = (since) =>
        since === INICIO_HOJE ? { count: 7, error: null }
          : since === INICIO_24H ? { count: 42, error: null }
            : { count: null, error: { message: `recorte inesperado: ${since}` } };

      const sistema = await contextoEnviado();

      expect(mensagens.gte).toEqual([
        { column: 'created_at', value: INICIO_24H },
        { column: 'created_at', value: INICIO_HOJE },
      ]);
      expect(sistema).toContain('Período: últimas 24h');
      expect(sistema).toContain('Mensagens no período: 42');
      expect(sistema).toContain('Período "hoje": Hoje (desde 00:00 de São Paulo');
      expect(sistema).toContain('fuso America/Sao_Paulo');
      expect(sistema).toContain('Mensagens hoje: 7');
      expect(sistema).toContain('Se a pergunta disser "hoje", use o recorte "hoje"');
    });

    it('erro na contagem de "hoje" vira "não medido", nunca zero nem o número das 24h', async () => {
      mensagens.resultado = (since) =>
        since === INICIO_HOJE ? { count: null, error: { message: 'timeout' } } : { count: 42, error: null };

      const sistema = await contextoEnviado();

      expect(sistema).toContain('Mensagens no período: 42');
      expect(sistema).toContain('Mensagens hoje: não medido');
      expect(sistema).not.toContain('Mensagens hoje: 42');
      expect(sistema).not.toContain('Mensagens hoje: 0');
    });
  });

  describe('IA-118: recorte "expediente" montado no servidor', () => {
    // 01/12/2026 12:30 em São Paulo: expediente das 08:00 às 18:00 (11:00Z a 21:00Z).
    const AGORA = new Date('2026-12-01T15:30:00.000Z');
    const ABRE = '2026-12-01T11:00:00.000Z';
    const FECHA = '2026-12-01T21:00:00.000Z';

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(AGORA);
    });
    afterEach(() => vi.useRealTimers());

    it('mede as mensagens entre a abertura e agora e declara a janela no contexto', async () => {
      mockRpc({
        warroom_queue_stats: { data: [FILA], error: null },
        warroom_agent_today: { data: [AGENTE], error: null },
        managerial_shift_window: { data: [{ opens_at: ABRE, closes_at: FECHA, is_open_now: true }], error: null },
      });
      mensagens.resultado = (since, lte) =>
        since === ABRE
          ? { count: 7, error: lte === AGORA.toISOString() ? null : { message: `janela errada: ${lte}` } }
          : { count: 42, error: null };

      const sistema = await contextoEnviado();

      expect(mensagens.gte).toContainEqual({ column: 'created_at', value: ABRE });
      expect(sistema).toContain('Período "expediente": expediente de hoje');
      expect(sistema).toContain('em andamento');
      expect(sistema).toContain('Mensagens no expediente: 7');
      expect(sistema).toContain('se disser "expediente"');
    });

    it('dia sem expediente configurado não vira 09:00–18:00: declara o vazio e não mede', async () => {
      mockRpc({
        warroom_queue_stats: { data: [FILA], error: null },
        warroom_agent_today: { data: [AGENTE], error: null },
        managerial_shift_window: { data: [], error: null },
      });

      const sistema = await contextoEnviado();

      expect(sistema).toContain('nenhuma conexão conectada tem horário aberto hoje');
      expect(sistema).toContain('Mensagens no expediente: não medido');
      expect(mensagens.gte).not.toContainEqual({ column: 'created_at', value: ABRE });
    });

    it('erro na janela do servidor não derruba a resposta nem inventa expediente', async () => {
      mockRpc({
        warroom_queue_stats: { data: [FILA], error: null },
        warroom_agent_today: { data: [AGENTE], error: null },
        managerial_shift_window: { data: null, error: { message: 'permission denied' } },
      });

      const sistema = await contextoEnviado();

      expect(sistema).toContain('Mensagens no expediente: não medido');
      expect(sistema).not.toContain('expediente de hoje');
      expect(sistema).toContain('Mensagens no período: 42');
    });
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
