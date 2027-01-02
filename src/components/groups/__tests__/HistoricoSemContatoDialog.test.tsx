import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { HistoricoSemContatoDialog } from '../HistoricoSemContatoDialog';

const conversas = [
  { id: 'g1', nome: 'Grupo Teste', telefone: '1203630000', grupo: true, motivo: null, mensagens: 101, ultima: '2026-12-22T15:00:00Z' },
  { id: 'p1', nome: null, telefone: '', grupo: false, motivo: 'sem numero', mensagens: 1, ultima: null },
];
const linha = (i: number) => ({
  id: `m${i}`, criada_em: new Date(Date.UTC(2026, 0, 1, 12) - i * 60_000).toISOString(), ordem: 1000 - i, autor: 'cliente', atendente_nome: null, tipo: 'text', conteudo: `texto ${i}`,
  arquivo_caminho: null, arquivo_mimetype: null, arquivo_bytes: null, aviso: null, nota_interna: false, apagada: false, possivel_repetida: false, dados: null,
});
const abrir = (lista?: 'sem-contato' | 'outro-numero') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <HistoricoSemContatoDialog open lista={lista} onOpenChange={() => undefined} />
  </QueryClientProvider>,
);

beforeEach(() => {
  rpc.mockReset();
  rpc.mockImplementation((nome: string, args: { p_antes_id?: string | null }) => Promise.resolve({
    error: null,
    data: nome === 'historico_sem_contato' ? conversas : args.p_antes_id ? [linha(100)] : Array.from({ length: 100 }, (_, i) => linha(i)),
  }));
});

describe('histórico do WhaTicket sem contato', () => {
  it('lista grupos e conversas sem número, e filtra', async () => {
    abrir();
    expect(await screen.findByText('Grupo Teste')).toBeInTheDocument();
    expect(screen.getByText('Sem nome')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filtrar conversas'), { target: { value: 'grupo t' } });
    expect(screen.queryByText('Sem nome')).not.toBeInTheDocument();
  });

  it('abre em ordem cronológica e busca as anteriores a partir da mais antiga', async () => {
    abrir();
    fireEvent.click(await screen.findByText('Grupo Teste'));
    expect((await screen.findAllByTestId('historico-message'))[0]).toHaveTextContent('texto 99');
    expect(screen.getAllByText('Participante do grupo').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Mensagens anteriores'));
    await waitFor(() => expect(screen.getAllByTestId('historico-message')).toHaveLength(101));
    expect(screen.getAllByTestId('historico-message')[0]).toHaveTextContent('texto 100');
    expect(rpc).toHaveBeenLastCalledWith('historico_da_conversa_sem_contato', expect.objectContaining({ p_conversa_id: 'g1', p_antes_id: 'm99' }));
    expect(screen.queryByText('Mensagens anteriores')).not.toBeInTheDocument();
  });

  it('outro WhatsApp usa só as funções dele e diz de quem é', async () => {
    rpc.mockImplementation((nome: string) => Promise.resolve({
      error: null,
      data: nome === 'historico_outro_numero_lista' ? [{ ...conversas[0], motivo: 'Titular Teste' }] : [{ ...linha(0), autor: 'atendente', atendente_nome: 'Titular Teste', dados: { complemento: { citada_texto: 'fala citada', citada_autor: 'atendente', reacoes: [{ emoji: '👍', equipe: true }] } } }],
    }));
    abrir('outro-numero');
    expect(await screen.findByText('Histórico de outro WhatsApp')).toBeInTheDocument();
    fireEvent.click(await screen.findByText('Grupo Teste'));
    expect(await screen.findByText('WhatsApp de Titular Teste. Não é o da empresa.')).toBeInTheDocument();
    expect(screen.getAllByText('Titular Teste')).toHaveLength(2); // na mensagem e na citação
    expect(screen.getByTitle('Reação de Titular Teste')).toBeInTheDocument();
    expect(screen.queryByText('Equipe')).not.toBeInTheDocument();
    expect(new Set(rpc.mock.calls.map(([nome]) => nome))).toEqual(new Set(['historico_outro_numero_lista', 'historico_outro_numero_conversa']));
  });

  it('a lista sem contato não chama as funções do outro WhatsApp', async () => {
    abrir();
    await screen.findByText('Grupo Teste');
    expect(rpc.mock.calls.some(([nome]) => String(nome).includes('outro_numero'))).toBe(false);
  });

  it('falha ao listar não passa por lista vazia', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });
    abrir();
    expect(await screen.findByText('Não carregou. Tentar de novo')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma conversa.')).not.toBeInTheDocument();
  });
});
