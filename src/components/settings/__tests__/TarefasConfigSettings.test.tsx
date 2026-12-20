import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// O painel conversa com o banco so por RPC; o mock devolve o mesmo formato das
// funcoes reais (`{ok:true,...}` / `{ok:false,error:'<motivo>'}`).
const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { TarefasConfigSettings } from '../TarefasConfigSettings';
import { toast } from 'sonner';

const ITENS = [
  {
    chave: 'papeis_configuram_regra',
    valor: [],
    descricao: 'Papéis que podem CONFIGURAR regra, robô e modelo de aviso.',
    atualizado_em: '2026-12-20T10:00:00Z',
  },
  { chave: 'papeis_aprovam_aviso', valor: ['coordenador'], descricao: null, atualizado_em: '2026-12-20T10:00:00Z' },
  { chave: 'papel_coordenador', valor: 'coordenador', descricao: null, atualizado_em: '2026-12-20T10:00:00Z' },
  { chave: 'papel_vago_sla_horas_uteis', valor: 4, descricao: null, atualizado_em: '2026-12-20T10:00:00Z' },
  { chave: 'robo_parado_sla_horas_uteis', valor: 8, descricao: null, atualizado_em: '2026-12-20T10:00:00Z' },
  { chave: 'fuso_horario', valor: 'America/Sao_Paulo', descricao: null, atualizado_em: '2026-12-20T10:00:00Z' },
];

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<TarefasConfigSettings />, { wrapper: Wrapper });
}

describe('TarefasConfigSettings', () => {
  beforeEach(() => {
    rpc.mockReset();
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('sem permissao: mostra acesso restrito, sem formulario', async () => {
    rpc.mockResolvedValue({ data: { ok: false, error: 'sem_permissao' }, error: null });
    montar();
    expect(await screen.findByText('Acesso restrito')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar alterações/ })).not.toBeInTheDocument();
  });

  it('erro de transporte: mostra o erro e oferece tentar de novo', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    montar();
    expect(await screen.findByText('Não deu para ler a configuração')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
  });

  it('sem chave nenhuma: estado vazio aponta as migrations', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: [] }, error: null });
    montar();
    expect(await screen.findByText('Nenhuma chave de configuração')).toBeInTheDocument();
  });

  it('admin: carrega as chaves, separa as de so leitura e comeca sem nada a salvar', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: ITENS }, error: null });
    montar();
    expect(await screen.findByText('Papéis que configuram regras, robôs e avisos')).toBeInTheDocument();
    // chave fora da lista branca do banco nao vira campo editavel
    expect(screen.getByText('Outras chaves (só leitura)')).toBeInTheDocument();
    expect(screen.getByText('fuso_horario')).toBeInTheDocument();
    expect(screen.getByText('Nada alterado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Salvar alterações/ })).toBeDisabled();
  });

  it('adicionar papel habilita o salvar e envia so a chave alterada', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: ITENS }, error: null });
    montar();
    const campo = await screen.findByLabelText('Novo papel para Papéis que configuram regras, robôs e avisos');
    fireEvent.change(campo, { target: { value: 'admin' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Adicionar/ })[0]);

    expect(screen.getByText('1 chave alterada.')).toBeInTheDocument();

    rpc.mockResolvedValueOnce({ data: { ok: true, salvos: 1 }, error: null });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/ }));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('tarefas_admin_config_salvar', {
        p_itens: [{ chave: 'papeis_configuram_regra', valor: ['admin'] }],
      }),
    );
  });

  it('remover papel da lista tambem conta como alteracao', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: ITENS }, error: null });
    montar();
    const remover = await screen.findByRole('button', { name: 'Remover coordenador' });
    fireEvent.click(remover);
    expect(screen.getByText('1 chave alterada.')).toBeInTheDocument();
  });

  it('recusa do banco no salvar vira mensagem traduzida', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: ITENS }, error: null });
    montar();
    const sla = await screen.findByLabelText('Prazo para cobrir papel vago (horas úteis)');
    fireEvent.change(sla, { target: { value: '0' } });
    rpc.mockResolvedValueOnce({ data: { ok: false, error: 'valor_invalido' }, error: null });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/ }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('O valor não tem o formato que essa chave exige.'),
    );
  });

  it('campo numerico em branco nao e enviado como nulo', async () => {
    rpc.mockResolvedValue({ data: { ok: true, itens: ITENS }, error: null });
    montar();
    const sla = await screen.findByLabelText('Prazo para robô parado (horas úteis)');
    fireEvent.change(sla, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/ }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Preencha todos os campos alterados antes de salvar.'),
    );
    expect(rpc).not.toHaveBeenCalledWith('tarefas_admin_config_salvar', expect.anything());
  });
});
