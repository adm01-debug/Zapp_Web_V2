import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

// Mock no LIMITE (cliente Supabase): a aba e o hook reais rodam; só as respostas
// do PostgREST são controladas pelo teste.
const { estado, mockUpsert, mockRpc, mockLike } = vi.hoisted(() => ({
  estado: {
    flags: { data: [] as unknown[] | null, error: null as unknown },
    conexoes: { data: [] as unknown[] | null, error: null as unknown },
  },
  mockUpsert: vi.fn(),
  mockRpc: vi.fn(),
  mockLike: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela === 'feature_flags') {
        return {
          select: () => ({
            like: (...args: unknown[]) => {
              mockLike(...args);
              return { order: async () => estado.flags };
            },
          }),
          upsert: mockUpsert,
        };
      }
      return { select: () => ({ order: async () => estado.conexoes }) };
    },
    rpc: mockRpc,
  },
}));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'admin-1' } }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { AiKillSwitchTab } from '../AiKillSwitchTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { toast } from 'sonner';

const USERS = [{ user_id: 'admin-1', name: 'Ana Admin' }];
const CONEXAO_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

const VOZ = { key: 'ai.capability.voice', enabled: true, description: 'voz', updated_at: '2026-11-25T13:00:00Z', updated_by: null };
const COPILOTO = { key: 'ai.capability.copilot_live', enabled: false, description: null, updated_at: '2026-11-30T15:30:00Z', updated_by: 'admin-1' };
const GEMINI = { key: 'ai.provider.gemini', enabled: true, description: null, updated_at: '2026-11-25T13:00:00Z', updated_by: null };

function renderizar() {
  return render(<AiKillSwitchTab users={USERS} />, { wrapper: TestQueryWrapper });
}

function confirmar(botao: 'Desligar' | 'Ligar') {
  const dialogo = screen.getByRole('alertdialog');
  fireEvent.click(within(dialogo).getByRole('button', { name: botao }));
}

describe('AiKillSwitchTab — IA-009', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estado.flags = { data: [COPILOTO, VOZ, GEMINI], error: null };
    estado.conexoes = { data: [{ id: CONEXAO_ID, name: 'Comercial' }], error: null };
    mockUpsert.mockResolvedValue({ data: null, error: null });
    mockRpc.mockResolvedValue({ data: null, error: null });
  });

  it('anuncia o carregamento', () => {
    estado.flags = new Promise(() => {}) as never;
    renderizar();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando chaves de IA…');
  });

  it('lê só as chaves ai.* e agrupa capacidades, provedores e conexões', async () => {
    renderizar();
    const capacidades = await screen.findByRole('region', { name: 'Capacidades' });
    expect(mockLike).toHaveBeenCalledWith('key', 'ai.%');
    expect(within(capacidades).getByText('Voz e áudio (ElevenLabs)')).toBeInTheDocument();
    expect(within(capacidades).getByText('Copiloto de vendas ao vivo')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Provedores' })).getByText('Google Gemini')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Robô por conexão' })).getByText('Comercial')).toBeInTheDocument();
  });

  it('mostra autor e horário de quem alterou; semente aparece como valor padrão', async () => {
    renderizar();
    expect(await screen.findByText(/Alterado por Ana Admin em/)).toBeInTheDocument();
    expect(screen.getAllByText('Valor padrão (sem alteração registrada)')).toHaveLength(2);
  });

  it('não oferece chatbot_l1 quando a linha não existe (ausência = desligado no servidor)', async () => {
    renderizar();
    await screen.findByRole('region', { name: 'Capacidades' });
    expect(screen.queryByText('Robô de atendimento (nível 1)')).not.toBeInTheDocument();
  });

  it('desligar pede confirmação e grava enabled=false com autor, auditoria e só key/enabled/updated_by', async () => {
    renderizar();
    fireEvent.click(await screen.findByRole('switch', { name: 'Desligar Voz e áudio (ElevenLabs)' }));
    expect(mockUpsert).not.toHaveBeenCalled();
    confirmar('Desligar');

    await waitFor(() => expect(mockUpsert).toHaveBeenCalledWith(
      { key: 'ai.capability.voice', enabled: false, updated_by: 'admin-1' },
      { onConflict: 'key' },
    ));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('log_audit_event', expect.objectContaining({
      p_action: 'settings_changed',
      p_entity_type: 'feature_flag',
      p_entity_id: 'ai.capability.voice',
    })));
    expect(toast.success).toHaveBeenCalledWith('IA desligada.');
  });

  it('cancelar a confirmação não grava nada', async () => {
    renderizar();
    fireEvent.click(await screen.findByRole('switch', { name: 'Desligar Google Gemini' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('conexão sem linha aparece ativa e pausar cria ai.bot.<id> com enabled=false', async () => {
    renderizar();
    const robo = await screen.findByRole('region', { name: 'Robô por conexão' });
    expect(within(robo).getByText('Ativo')).toBeInTheDocument();
    expect(within(robo).getByText('Sem pausa registrada')).toBeInTheDocument();

    fireEvent.click(within(robo).getByRole('switch', { name: 'Desligar Comercial' }));
    confirmar('Desligar');
    await waitFor(() => expect(mockUpsert).toHaveBeenCalledWith(
      { key: `ai.bot.${CONEXAO_ID}`, enabled: false, updated_by: 'admin-1' },
      { onConflict: 'key' },
    ));
  });

  it('conexão com enabled=false aparece pausada e pode ser reativada', async () => {
    estado.flags = { data: [{ key: `ai.bot.${CONEXAO_ID}`, enabled: false, description: null, updated_at: '2026-11-30T10:00:00Z', updated_by: 'admin-1' }], error: null };
    renderizar();
    const robo = await screen.findByRole('region', { name: 'Robô por conexão' });
    expect(within(robo).getByText('Pausado')).toBeInTheDocument();
    fireEvent.click(within(robo).getByRole('switch', { name: 'Ligar Comercial' }));
    confirmar('Ligar');
    await waitFor(() => expect(mockUpsert).toHaveBeenCalledWith(
      { key: `ai.bot.${CONEXAO_ID}`, enabled: true, updated_by: 'admin-1' },
      { onConflict: 'key' },
    ));
  });

  it('falha ao gravar avisa e não registra auditoria', async () => {
    mockUpsert.mockResolvedValue({ data: null, error: { code: '42501', message: 'new row violates row-level security policy for table "feature_flags"' } });
    renderizar();
    fireEvent.click(await screen.findByRole('switch', { name: 'Desligar Google Gemini' }));
    confirmar('Desligar');
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Acesso negado. Você não tem permissão para executar esta ação.'));
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('erro de leitura mostra mensagem sem detalhe do banco e botão de tentar de novo', async () => {
    estado.flags = { data: null, error: { message: 'relation "feature_flags" does not exist' } };
    renderizar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar as chaves de IA. Tente novamente.');
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
  });

  it('estados vazios por grupo', async () => {
    estado.flags = { data: [], error: null };
    estado.conexoes = { data: [], error: null };
    renderizar();
    expect(await screen.findByText('Nenhuma chave de capacidade cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma chave de provedor cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma conexão de WhatsApp cadastrada.')).toBeInTheDocument();
  });
});
