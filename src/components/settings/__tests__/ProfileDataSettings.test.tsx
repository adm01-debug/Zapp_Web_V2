/**
 * "Meus dados" na aba Aparência — a autoedição do próprio perfil.
 *
 * Antes: `useSecureProfileUpdate` existia e a RPC `update_own_profile` existia em produção,
 * mas nenhum componente importava o hook — o usuário não conseguia corrigir o próprio nome
 * em lugar nenhum do produto (só a foto, pelo AvatarUpload).
 *
 * Prova, no componente REAL: o formulário nasce com o nome e o aniversário do perfil em vigor,
 * salvar chama a RPC `update_own_profile` só com os campos editados e repõe o perfil vivo
 * (`refreshProfile`), e o botão fica bloqueado enquanto nada mudou.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfileDataSettings } from '../ProfileDataSettings';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  refreshProfile: vi.fn(),
  profile: null as Record<string, unknown> | null,
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: mocks.profile, refreshProfile: mocks.refreshProfile }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...a: unknown[]) => mocks.rpc(...a) },
}));

const PERFIL = { user_id: 'user-1', name: 'Nome Antigo', birthday: '1990-05-04', avatar_url: null };

function renderizar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ProfileDataSettings profile={mocks.profile as never} refreshProfile={mocks.refreshProfile} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  mocks.refreshProfile.mockReset().mockResolvedValue(undefined);
  mocks.profile = { ...PERFIL };
});

describe('Meus dados — autoedição do próprio perfil', () => {
  it('nasce com o nome e o aniversário do perfil em vigor', () => {
    renderizar();
    expect(screen.getByLabelText('Nome de exibição')).toHaveValue('Nome Antigo');
    expect(screen.getByLabelText('Aniversário')).toHaveValue('1990-05-04');
  });

  it('mostra o carregando enquanto o perfil não chegou', () => {
    mocks.profile = null;
    renderizar();
    expect(screen.getByText('Carregando seus dados...')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nome de exibição')).not.toBeInTheDocument();
  });

  it('salvar chama a RPC update_own_profile só com o campo editado e repõe o perfil vivo', async () => {
    renderizar();

    fireEvent.change(screen.getByLabelText('Nome de exibição'), { target: { value: 'Nome Novo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar meus dados' }));

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    expect(mocks.rpc).toHaveBeenCalledWith(
      'update_own_profile',
      expect.objectContaining({ p_display_name: 'Nome Novo', p_birthday: undefined }),
    );
    await waitFor(() => expect(mocks.refreshProfile).toHaveBeenCalledTimes(1));
  });

  it('salvar manda o aniversário escolhido no formato da coluna', async () => {
    renderizar();

    fireEvent.change(screen.getByLabelText('Aniversário'), { target: { value: '1991-07-16' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar meus dados' }));

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    expect(mocks.rpc).toHaveBeenCalledWith(
      'update_own_profile',
      expect.objectContaining({ p_birthday: '1991-07-16', p_display_name: undefined }),
    );
  });

  it('botão fica bloqueado enquanto nada mudou', () => {
    renderizar();
    expect(screen.getByRole('button', { name: 'Salvar meus dados' })).toBeDisabled();
  });

  it('nome só com espaços bloqueia o salvar e diz por quê', () => {
    renderizar();

    fireEvent.change(screen.getByLabelText('Nome de exibição'), { target: { value: '   ' } });

    expect(screen.getByRole('button', { name: 'Salvar meus dados' })).toBeDisabled();
    expect(screen.getByTestId('meus-dados-erro')).toHaveTextContent('não pode ficar vazio');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('axe não acusa violações de acessibilidade no formulário', async () => {
    const { container } = renderizar();
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toHaveLength(0);
  });

  it('apagar o aniversário bloqueia o salvar: a RPC não remove a data', () => {
    renderizar();

    fireEvent.change(screen.getByLabelText('Aniversário'), { target: { value: '' } });

    expect(screen.getByRole('button', { name: 'Salvar meus dados' })).toBeDisabled();
    expect(screen.getByTestId('meus-dados-erro')).toHaveTextContent('não pode ser apagado por aqui');
  });
});
