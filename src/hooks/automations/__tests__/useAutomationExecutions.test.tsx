import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  LIMITE_DE_EXECUCOES,
  descreverAcao,
  listaDeAcoes,
  useAutomationExecutions,
} from '@/hooks/automations/useAutomationExecutions';

/**
 * `automation_executions` é escrita pelo `run_automations` (SECURITY DEFINER,
 * só service_role) e lida pela UI com SELECT de admin/supervisor. Estes casos
 * fixam o contrato de leitura — filtro pela automação, ordem decrescente e teto
 * de linhas — e a tradução das ações, que vêm como `to_jsonb(text[])`.
 */

const chamada = vi.hoisted(() => ({
  select: '' as string,
  eqColuna: '' as string,
  eqValor: null as unknown,
  orderColuna: '' as string,
  orderOpcoes: null as unknown,
  limite: 0 as number,
  resposta: { data: [] as unknown[] | null, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (colunas: string) => {
        chamada.select = colunas;
        return {
          eq: (coluna: string, valor: unknown) => {
            chamada.eqColuna = coluna;
            chamada.eqValor = valor;
            return {
              order: (coluna2: string, opcoes: unknown) => {
                chamada.orderColuna = coluna2;
                chamada.orderOpcoes = opcoes;
                return {
                  limit: (n: number) => {
                    chamada.limite = n;
                    return Promise.resolve(chamada.resposta);
                  },
                };
              },
            };
          },
        };
      },
    }),
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  chamada.select = '';
  chamada.eqColuna = '';
  chamada.eqValor = null;
  chamada.orderColuna = '';
  chamada.orderOpcoes = null;
  chamada.limite = 0;
  chamada.resposta = { data: [], error: null };
});

describe('listaDeAcoes', () => {
  it('devolve as strings do array vindo do banco', () => {
    expect(listaDeAcoes(['send_message:abc', 'add_tag:vip'])).toEqual(['send_message:abc', 'add_tag:vip']);
  });

  it('descarta itens que não são string em vez de quebrar a tela', () => {
    expect(listaDeAcoes(['add_tag:vip', 3, null, { type: 'x' }] as never)).toEqual(['add_tag:vip']);
  });

  it('valor que não é array vira lista vazia', () => {
    expect(listaDeAcoes(null)).toEqual([]);
    expect(listaDeAcoes('send_message')).toEqual([]);
    expect(listaDeAcoes({} as never)).toEqual([]);
  });
});

describe('descreverAcao', () => {
  it('traduz o tipo conhecido e separa o detalhe', () => {
    expect(descreverAcao('send_message:f1e2')).toEqual({ rotulo: 'Enviar Mensagem', detalhe: 'f1e2' });
  });

  it('mantém o motivo de uma ação pulada', () => {
    expect(descreverAcao('add_tag: tag nao informada')).toEqual({
      rotulo: 'Adicionar Tag',
      detalhe: 'tag nao informada',
    });
  });

  it('sem detalhe devolve só o rótulo', () => {
    expect(descreverAcao('close_conversation')).toEqual({ rotulo: 'Fechar Conversa', detalhe: '' });
  });

  it('tipo desconhecido mantém o texto cru — o histórico não esconde ação registrada', () => {
    expect(descreverAcao('acao_nova:detalhe')).toEqual({ rotulo: 'acao_nova', detalhe: 'detalhe' });
  });
});

describe('useAutomationExecutions', () => {
  it('filtra pela automação, ordena do mais recente e limita as linhas', async () => {
    chamada.resposta = { data: [{ id: 'e1' }], error: null };

    const { result } = renderHook(() => useAutomationExecutions('auto-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(chamada.eqColuna).toBe('automation_id');
    expect(chamada.eqValor).toBe('auto-1');
    expect(chamada.orderColuna).toBe('created_at');
    expect(chamada.orderOpcoes).toEqual({ ascending: false });
    expect(chamada.limite).toBe(LIMITE_DE_EXECUCOES);
    expect(result.current.data).toEqual([{ id: 'e1' }]);
  });

  it('traz o contato junto para o histórico mostrar quem recebeu', async () => {
    const { result } = renderHook(() => useAutomationExecutions('auto-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(chamada.select).toContain('contact:contacts(name, phone)');
  });

  it('sem automação selecionada não consulta o banco', () => {
    const { result } = renderHook(() => useAutomationExecutions(null), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
    expect(chamada.eqColuna).toBe('');
  });

  it('erro do PostgREST sobe para quem chama — lista vazia não pode virar "nunca executou"', async () => {
    chamada.resposta = { data: null, error: { code: '42501', message: 'permission denied' } };

    const { result } = renderHook(() => useAutomationExecutions('auto-1'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('data nula vira lista vazia', async () => {
    chamada.resposta = { data: null, error: null };

    const { result } = renderHook(() => useAutomationExecutions('auto-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});
