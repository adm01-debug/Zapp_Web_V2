/**
 * Aba Limiares — limiar de alerta (operação e IA) e preço de modelo.
 *
 * O defeito: `ops_alert_thresholds` (4 sinais que o monitor usa para abrir alerta na Sala
 * de Crise) tinha RLS habilitada SEM policy e sem grant para `authenticated` — o app nem
 * lia; `ai_alert_thresholds` era só leitura; `ai_model_prices` tinha INSERT barrado pela
 * RLS, então modelo sem preço somava custo zero no relatório de IA. Antes da correção
 * (vermelho): `LimiaresTab` não existia e mudar qualquer um desses valores era SQL manual.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam, com a forma exata
 * das linhas que as RPCs devolvem.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';

const { mockRpc, mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));
vi.mock('sonner', () => ({ toast: { success: mockToastSuccess, error: mockToastError } }));

import { LimiaresTab } from '../LimiaresTab';
import { percentualDeDisco, sinaisEstourados, mapPrecos } from '@/hooks/admin/useLimiaresEAlertas';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const LIMIARES_OPS = [
  { sinal: 'backup', limiar: 180, unidade: 'minutos', habilitado: true, descricao: 'Minutos desde o ultimo WAL arquivado com sucesso.', atualizado_em: '2026-12-01T10:00:00Z' },
  { sinal: 'conexao_whatsapp', limiar: 3, unidade: 'amostras', habilitado: true, descricao: 'Amostras seguidas de conexao caida.', atualizado_em: '2026-12-01T10:00:00Z' },
  { sinal: 'conexoes', limiar: 85, unidade: 'percentual', habilitado: true, descricao: 'Conexoes abertas em relacao a max_connections.', atualizado_em: '2026-12-01T10:00:00Z' },
  { sinal: 'disco', limiar: 90, unidade: 'percentual', habilitado: true, descricao: 'Uso do banco em relacao ao tamanho maximo assumido (10 GB).', atualizado_em: '2026-12-01T10:00:00Z' },
];

const LIMIARES_IA = [
  { escopo: 'capacidade', alvo_id: '*', sinal: 'erros', limiar: 0.5, min_samples: 20, habilitado: true, atualizado_em: null, atualizado_por: null },
  { escopo: 'usuario', alvo_id: '*', sinal: 'gasto', limiar: 500000, min_samples: 10, habilitado: true, atualizado_em: '2026-12-10T12:00:00Z', atualizado_por: 'Dona Admin' },
];

const PRECOS = [
  { id: 'p1', modelo: 'gpt-4o', unidade: 'input_token', moeda: 'USD', preco: 0.0000025, fonte: 'internal', vigencia_de: '2026-10-01T00:00:00Z', vigencia_ate: null, provedor: 'OpenRouter', notas: null },
  { id: 'p2', modelo: 'gpt-4o', unidade: 'output_token', moeda: 'USD', preco: 0.00001, fonte: 'internal', vigencia_de: '2026-10-01T00:00:00Z', vigencia_ate: null, provedor: 'OpenRouter', notas: null },
];

// Banco com 95,5% do espaço usado: acima do limiar de 90 e abaixo do de conexões.
const SAUDE = {
  disco_bytes: 10253659238,
  disco_limite: 10737418240,
  conexoes: 20,
  max_conexoes: 100,
  ultimo_wal: '2026-12-17T02:00:00Z',
  minutos_sem_wal: 30,
  whatsapp_caido: 0,
};

function respostaPadrao(fn: string) {
  if (fn === 'limiares_ops_listar') return { data: LIMIARES_OPS, error: null };
  if (fn === 'limiares_ia_listar') return { data: LIMIARES_IA, error: null };
  if (fn === 'precos_modelo_ia_listar') return { data: PRECOS, error: null };
  if (fn === 'ops_saude_painel') return { data: SAUDE, error: null };
  return { data: null, error: null };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockImplementation((fn: string) => Promise.resolve(respostaPadrao(fn)));
});

function montar(podeEditar = true) {
  return render(<TestQueryWrapper><LimiaresTab podeEditar={podeEditar} /></TestQueryWrapper>);
}

describe('LimiaresTab — limiar de alerta e preço de modelo ganham tela', () => {
  it('mostra a saúde medida e marca o sinal que já está acima do limiar', async () => {
    montar();
    expect(await screen.findByTestId('limiares-disco')).toHaveTextContent('95.49%');
    expect(screen.getByTestId('limiares-conexoes')).toHaveTextContent('20%');
    expect(screen.getByTestId('limiares-backup')).toHaveTextContent('30 min');
    const linhaDisco = await screen.findByRole('row', { name: /Espaço do banco/ });
    expect(within(linhaDisco).getByText('Acima do limiar')).toBeInTheDocument();
    const linhaBackup = screen.getByRole('row', { name: /Backup \(WAL\) parado/ });
    expect(within(linhaBackup).getByText('Dentro')).toBeInTheDocument();
  });

  it('lista os 4 limiares de operação com unidade e descrição', async () => {
    montar();
    expect(await screen.findByRole('row', { name: /Conexões abertas/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Conexão de WhatsApp caída/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Limiar de Espaço do banco')).toHaveValue('90');
  });

  it('só salva o limiar de operação depois que o valor muda, e manda o que foi digitado', async () => {
    montar();
    const campo = await screen.findByLabelText('Limiar de Espaço do banco');
    const linha = screen.getByRole('row', { name: /Espaço do banco/ });
    expect(within(linha).getByRole('button', { name: /Salvar/ })).toBeDisabled();

    fireEvent.change(campo, { target: { value: '80' } });
    const botao = within(linha).getByRole('button', { name: /Salvar/ });
    expect(botao).toBeEnabled();
    fireEvent.click(botao);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('limiar_ops_salvar', { p_sinal: 'disco', p_limiar: 80, p_habilitado: true });
    });
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('recusa limiar de operação negativo sem chamar o banco', async () => {
    montar();
    const campo = await screen.findByLabelText('Limiar de Espaço do banco');
    fireEvent.change(campo, { target: { value: '-5' } });
    const linha = screen.getByRole('row', { name: /Espaço do banco/ });
    expect(within(linha).getByRole('button', { name: /Salvar/ })).toBeDisabled();
    expect(mockRpc).not.toHaveBeenCalledWith('limiar_ops_salvar', expect.anything());
  });

  it('salva limiar de IA com escopo, sinal, alvo e mínimo de amostras', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /IA/ }));
    const campo = await screen.findByLabelText(/Limiar de Por usuário — gasto/);
    fireEvent.change(campo, { target: { value: '900000' } });
    const linha = screen.getByRole('row', { name: /Por usuário — gasto/ });
    fireEvent.click(within(linha).getByRole('button', { name: /Salvar/ }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('limiar_ia_salvar', {
        p_escopo: 'usuario',
        p_sinal: 'gasto',
        p_limiar: 900000,
        p_min_samples: 10,
        p_habilitado: true,
        p_alvo_id: '*',
      });
    });
  });

  it('registra preço novo e limpa o formulário', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Preços/ }));
    const modelo = await screen.findByLabelText('Modelo');
    fireEvent.change(modelo, { target: { value: 'google/gemini-3.8-flash' } });
    fireEvent.change(screen.getByLabelText('Preço por unidade (USD)'), { target: { value: '0.00000083' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar preço/ }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('preco_modelo_ia_registrar', {
        p_modelo: 'google/gemini-3.8-flash',
        p_unidade: 'input_token',
        p_preco: 0.00000083,
        p_moeda: 'USD',
        p_fonte: 'internal',
        p_notas: null,
      });
    });
    await waitFor(() => expect(screen.getByLabelText('Modelo')).toHaveValue(''));
  });

  it('supervisor (sem edição) vê os números mas nenhum botão de salvar nem o formulário de preço', async () => {
    montar(false);
    expect(await screen.findByLabelText('Limiar de Espaço do banco')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Salvar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Checar alertas agora/ })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Preços/ }));
    expect(screen.queryByRole('button', { name: /Registrar preço/ })).not.toBeInTheDocument();
  });

  it('mostra o recado do banco quando a RPC recusa, sem vazar nome de função', async () => {
    mockRpc.mockImplementation((fn: string) =>
      fn === 'limiares_ops_listar'
        ? Promise.resolve({ data: null, error: { message: 'permission denied for function limiares_ops_listar', code: '42501' } })
        : Promise.resolve(respostaPadrao(fn)));
    montar();
    const aviso = await screen.findByText(/não foi possível|sem permissão|acesso/i);
    expect(aviso.textContent ?? '').not.toContain('limiares_ops_listar');
  });

  it('checar agora chama a RPC de checagem e conta o que mudou', async () => {
    mockRpc.mockImplementation((fn: string) =>
      fn === 'ops_alertas_checar_agora'
        ? Promise.resolve({ data: { criados: ['disco'], resolvidos: [] }, error: null })
        : Promise.resolve(respostaPadrao(fn)));
    montar();
    fireEvent.click(await screen.findByRole('button', { name: /Checar alertas agora/ }));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('ops_alertas_checar_agora', {}));
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith(expect.stringContaining('1 alerta(s) aberto(s)')));
  });

  it('percentual e sinais estourados seguem a conta do monitor', () => {
    const saude = { discoBytes: 10253659238, discoLimite: 10737418240, conexoes: 95, maxConexoes: 100, minutosSemWal: 200, whatsappCaido: 0 };
    expect(percentualDeDisco(saude)).toBe(95.49);
    expect(sinaisEstourados(LIMIARES_OPS.map((l) => ({ ...l })), saude).sort()).toEqual(['backup', 'conexoes', 'disco']);
    // Sinal desligado nunca entra na conta, mesmo acima do limiar.
    const desligado = LIMIARES_OPS.map((l) => (l.sinal === 'disco' ? { ...l, habilitado: false } : { ...l }));
    expect(sinaisEstourados(desligado, saude)).not.toContain('disco');
  });

  it('linha de preço sem id, modelo ou unidade é descartada em vez de quebrar a tabela', () => {
    expect(mapPrecos([{ id: 'p1', modelo: 'gpt-4o', unidade: 'input_token', preco: '0.0000025' }, { id: null }, { modelo: 'x' }])).toHaveLength(1);
    expect(mapPrecos([{ id: 'p1', modelo: 'gpt-4o', unidade: 'input_token', preco: '0.0000025' }])[0].preco).toBe(0.0000025);
  });
});
