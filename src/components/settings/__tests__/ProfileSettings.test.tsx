import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { estado, salvar } = vi.hoisted(() => ({
  estado: {
    profile: {
      id: 'perf-1',
      name: 'Maria Souza',
      email: 'maria@exemplo.com',
      phone: '11988887777',
      birthday: '1990-04-12',
      signature: 'Maria - Suporte',
      nickname: null,
      job_title: null,
    } as Record<string, unknown> | null,
    isLoading: false,
    isError: false,
    isPending: false,
  },
  salvar: vi.fn(),
}));

vi.mock('@/hooks/auth/useSecureProfile', () => ({
  useOwnProfile: () => ({ data: estado.profile, isLoading: estado.isLoading, isError: estado.isError }),
  useSecureProfileUpdate: () => ({ mutate: salvar, isPending: estado.isPending }),
}));

import { ProfileSettings } from '@/components/settings/ProfileSettings';

/**
 * A RPC `update_own_profile` e o hook `useSecureProfileUpdate` existiam, com teste,
 * mas nenhuma tela os chamava: só um admin conseguia corrigir o nome/telefone de alguém,
 * pela tela de Administração. Estes testes fixam a entrada pessoal que faltava.
 */
beforeEach(() => {
  vi.clearAllMocks();
  estado.isLoading = false;
  estado.isError = false;
  estado.isPending = false;
  estado.profile = {
    id: 'perf-1',
    name: 'Maria Souza',
    email: 'maria@exemplo.com',
    phone: '11988887777',
    birthday: '1990-04-12',
    signature: 'Maria - Suporte',
    nickname: null,
    job_title: null,
  };
});

describe('ProfileSettings — Meu perfil', () => {
  it('preenche o formulário com o perfil atual', async () => {
    render(<ProfileSettings />);
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Maria Souza'));
    expect(screen.getByLabelText('Telefone')).toHaveValue('11988887777');
    expect(screen.getByLabelText('Aniversário')).toHaveValue('1990-04-12');
    expect(screen.getByLabelText('Assinatura nas mensagens')).toHaveValue('Maria - Suporte');
  });

  it('salva pela RPC com os campos editados', async () => {
    render(<ProfileSettings />);
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Maria Souza'));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Maria S. Souza' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar/i }));

    expect(salvar).toHaveBeenCalledWith({
      display_name: 'Maria S. Souza',
      phone: '11988887777',
      birthday: '1990-04-12',
      signature: 'Maria - Suporte',
    });
  });

  it('sem nenhuma alteração o botão fica desabilitado', async () => {
    render(<ProfileSettings />);
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Maria Souza'));
    expect(screen.getByRole('button', { name: /salvar/i })).toBeDisabled();
    expect(screen.getByText('Nada mudou ainda.')).toBeInTheDocument();
  });

  it('recusa nome em branco em vez de gravar vazio sobre um campo NOT NULL', async () => {
    render(<ProfileSettings />);
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Maria Souza'));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '   ' } });

    expect(screen.getByText('O nome não pode ficar em branco.')).toBeInTheDocument();
    const botao = screen.getByRole('button', { name: /salvar/i });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    expect(salvar).not.toHaveBeenCalled();
  });

  it('mostra estado de carregamento', () => {
    estado.isLoading = true;
    estado.profile = null;
    render(<ProfileSettings />);
    expect(screen.getByText('Carregando seu perfil...')).toBeInTheDocument();
  });

  it('mostra erro quando o perfil não carrega', () => {
    estado.isError = true;
    estado.profile = null;
    render(<ProfileSettings />);
    expect(screen.getByTestId('perfil-erro')).toBeInTheDocument();
  });

  it('enquanto salva, o botão não aceita um segundo clique', async () => {
    estado.isPending = true;
    render(<ProfileSettings />);
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Maria Souza'));
    const botao = screen.getByRole('button', { name: /salvando/i });
    expect(botao).toBeDisabled();
  });
});
