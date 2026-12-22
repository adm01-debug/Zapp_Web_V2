/**
 * Aba Eventos — malha de eventos entre sistemas (`eventos_painel_*` / `eventos_admin_*`).
 *
 * O defeito: a malha publica e recebe eventos em produção desde 19/12/2026 e NENHUMA
 * tela a mostrava — as tabelas (`outbox`, `outbox_entregas`, `evento_inbox`,
 * `evento_publicacao_falha`, `pode_fechar_sinais`) têm RLS habilitada sem policy e as
 * rotinas de conserto só tinham EXECUTE para `service_role`. Antes da correção
 * (vermelho): `EventosTab` não existia; fila parada, entrega morta e evento sem
 * destino só apareciam no SQL do banco.
 *
 * Mock só no limite (cliente Supabase e toast): a tela e o hook reais rodam, com a
 * forma exata das TABLEs que as RPCs devolvem.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const { mockRpc, mockToastSucesso, mockToastErro } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToastSucesso: vi.fn(),
  mockToastErro: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));
vi.mock('sonner', () => ({ toast: { success: mockToastSucesso, error: mockToastErro } }));

import { EventosTab } from '../EventosTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const EVENTO = '11111111-1111-4111-8111-111111111111';

const FILA = [{ destino: 'champions', ativo: true, pendentes: 2, com_erro: 1, mortos: 1, sem_destino: 3, idade_minutos: 95.4 }];
const ENTREGAS = [{
  evento_id: EVENTO, tipo: 'venda.sinalizou_fechamento.v1', destino: 'champions', status: 'erro',
  tentativas: 3, proxima_tentativa_em: '2026-12-17T01:00:00Z', reservado_em: null,
  entregue_em: null, ultimo_erro: 'http 500', ocorrido_em: '2026-12-17T00:00:00Z',
}];
const ENTRADAS = [{
  evento_id: '22222222-2222-4222-8222-222222222222', tipo: 'colaborador.criado.v1', origem: 'dp',
  ocorrido_em: '2026-12-17T00:00:00Z', recebido_em: '2026-12-17T00:00:05Z', processado_em: '2026-12-17T00:00:06Z',
}];
const FALHAS = [{
  id: 7, evento_id: null, tipo: 'venda.sinalizou_fechamento.v1', origem: 'zapp', motivo: 'sem_destino',
  chave_negocio: 'k1', versao: 1, criado_em: '2026-12-16T22:00:00Z', republicado_em: null, tem_destino: true,
}];
const SINAIS = [{
  id: '33333333-3333-4333-8333-333333333333', gatilho: 'cliente', status: 'publicado', motivo: null,
  evento_id: EVENTO, conversa_id: '44444444-4444-4444-8444-444444444444',
  telefone_mascarado: '•••••••••7777', recebido_em: null, criado_em: '2026-12-17T00:00:00Z',
}];

function responder(fn: string) {
  switch (fn) {
    case 'eventos_painel_fila': return { data: FILA, error: null };
    case 'eventos_painel_entregas': return { data: ENTREGAS, error: null };
    case 'eventos_painel_entradas': return { data: ENTRADAS, error: null };
    case 'eventos_painel_falhas': return { data: FALHAS, error: null };
    case 'eventos_painel_sinais': return { data: SINAIS, error: null };
    default: return { data: null, error: null };
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockImplementation((fn: string) => Promise.resolve(responder(fn)));
});

function montar() {
  return render(<TestQueryWrapper><EventosTab /></TestQueryWrapper>);
}

describe('EventosTab', () => {
  it('mostra o resumo da fila com os números do banco', async () => {
    montar();
    expect(await screen.findByTestId('eventos-com-erro')).toHaveTextContent('1');
    expect(screen.getByTestId('eventos-mortos')).toHaveTextContent('1');
    // `sem_destino` é total global repetido por destino: 3, nunca 3 × destinos.
    expect(screen.getByTestId('eventos-sem-destino')).toHaveTextContent('3');
    expect(screen.getByTestId('eventos-idade')).toHaveTextContent('95 min');
  });

  it('lista a entrega com erro e o último erro do destino', async () => {
    montar();
    // A linha da tabela, não o indicador do topo: "Com erro" aparece nos dois lugares.
    const linha = await screen.findByRole('row', { name: /champions/ });
    expect(within(linha).getByText('venda.sinalizou_fechamento.v1')).toBeInTheDocument();
    expect(within(linha).getByText('Com erro')).toBeInTheDocument();
    expect(within(linha).getByText('http 500')).toBeInTheDocument();
  });

  it('reenfileira a entrega só depois da confirmação', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: /Reenfileirar/i }));

    expect(mockRpc).not.toHaveBeenCalledWith('eventos_admin_reenfileirar', expect.anything());

    mockRpc.mockImplementation((fn: string) =>
      Promise.resolve(fn === 'eventos_admin_reenfileirar' ? { data: 1, error: null } : responder(fn)));

    const dialogo = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Reenfileirar' }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('eventos_admin_reenfileirar', { p_evento_id: EVENTO, p_destino: 'champions' });
    });
    await waitFor(() => expect(mockToastSucesso).toHaveBeenCalledWith('1 entrega(s) de volta na fila.'));
  });

  it('republica as falhas sem destino que hoje já têm destino ligado', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Falhas/i }));

    const botao = await screen.findByRole('button', { name: /Republicar sem destino/i });
    expect(botao).toBeEnabled();

    mockRpc.mockImplementation((fn: string) =>
      Promise.resolve(fn === 'eventos_admin_republicar_sem_destino' ? { data: 1, error: null } : responder(fn)));
    fireEvent.click(botao);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('eventos_admin_republicar_sem_destino', { p_tipo: null, p_limite: 100 });
    });
    await waitFor(() => expect(mockToastSucesso).toHaveBeenCalledWith('1 evento(s) republicado(s).'));
  });

  it('mostra o telefone do sinal sempre mascarado', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Pode fechar/i }));
    expect(await screen.findByText('•••••••••7777')).toBeInTheDocument();
    expect(screen.queryByText(/5531988887777/)).not.toBeInTheDocument();
  });

  it('acesso negado vira a mensagem do helper, sem nome de função', async () => {
    mockRpc.mockResolvedValue({ data: null, error: Object.assign(new Error('not_authorized'), { code: '42501' }) });
    montar();
    const erro = await screen.findByTestId('eventos-erro');
    expect(erro).toBeInTheDocument();
    expect(erro.textContent ?? '').not.toMatch(/eventos_painel|policy/i);
  });

  it('sem nenhuma entrega pendente a tabela diz isso em vez de ficar vazia', async () => {
    mockRpc.mockImplementation((fn: string) =>
      Promise.resolve(fn === 'eventos_painel_entregas' ? { data: [], error: null } : responder(fn)));
    montar();
    expect(await screen.findByTestId('eventos-entregas-vazio')).toBeInTheDocument();
  });
});
