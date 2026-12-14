/**
 * CV-110 — privacidade de mídia no encaminhamento.
 *
 * O hook `useMediaPrivacy` existia desde o plano do copiloto e nunca foi ligado
 * (`grep -rn "useMediaPrivacy" src` só achava o próprio arquivo e o barrel): o diálogo
 * reenviava o arquivo recebido do cliente — contrato, NF, boleto, CPF — para qualquer
 * contato sem um aviso.
 *
 * Aqui o diálogo é o REAL; o que é dublado é a camada de dados/envio (`useForwardMessage`).
 * O que se prova: o aviso na tela, o segundo clique obrigatório quando o risco é alto, e que
 * arquivo comum continua indo embora com um clique.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForwardMessageDialog } from '../ForwardMessageDialog';
import type { ForwardMediaItem } from '@/hooks/chat/useForwardMedia';

const fwd = vi.hoisted(() => ({
  handleForward: vi.fn(),
  handleClose: vi.fn(),
}));

vi.mock('@/hooks/chat/useForwardMessage', () => ({
  useForwardMessage: () => ({
    searchQuery: '', setSearchQuery: vi.fn(),
    selectedContacts: ['contato-2'], selectedGroups: [],
    filteredContacts: [{ id: 'contato-2', name: 'João Pedro', phone: '+5511888888888', avatar_url: '' }],
    filteredGroups: [],
    isLoading: false, isSending: false,
    activeTab: 'contacts' as const, setActiveTab: vi.fn(),
    toggleContact: vi.fn(), toggleGroup: vi.fn(),
    handleForward: fwd.handleForward, handleClose: fwd.handleClose,
    totalSelected: 1,
    progress: null,
    lastResult: null,
    failedTargets: [],
    retryFailed: vi.fn(),
  }),
}));

function item(filename: string, caption?: string): ForwardMediaItem {
  return { id: 'item-1', url: `https://cdn.exemplo/${filename}`, type: 'document', filename, caption: caption ?? null };
}

function montar(items: ForwardMediaItem[]) {
  return render(
    <ForwardMessageDialog open onOpenChange={vi.fn()} items={items} onForward={vi.fn()} />,
  );
}

function botaoEncaminhar() {
  return screen.getByRole('button', { name: 'Encaminhar' });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ForwardMessageDialog — privacidade de mídia (CV-110)', () => {
  it('documento sensível avisa e exige um segundo clique antes de reenviar', () => {
    montar([item('contrato_cliente_assinado.pdf')]);

    const aviso = screen.getByTestId('forward-privacidade-aviso');
    expect(aviso).toHaveTextContent('Pode conter dado pessoal do cliente');

    fireEvent.click(botaoEncaminhar());

    // Nada foi enviado ainda: a confirmação está na frente.
    expect(fwd.handleForward).not.toHaveBeenCalled();
    expect(screen.getByText('Reenviar documento do cliente?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Encaminhar mesmo assim' }));
    expect(fwd.handleForward).toHaveBeenCalledTimes(1);
  });

  it('cancelar a confirmação não reenvia nada', () => {
    montar([item('nota-fiscal-7788.pdf')]);

    fireEvent.click(botaoEncaminhar());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(fwd.handleForward).not.toHaveBeenCalled();
  });

  it('arquivo comum vai embora com um clique, sem aviso', () => {
    montar([item('logo-cliente.png')]);

    expect(screen.queryByTestId('forward-privacidade-aviso')).not.toBeInTheDocument();
    fireEvent.click(botaoEncaminhar());

    expect(fwd.handleForward).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Reenviar documento do cliente?')).not.toBeInTheDocument();
  });

  it('CPF na legenda avisa (risco médio) sem travar o envio', () => {
    montar([item('foto.jpg', 'meu cpf é 123.456.789-00')]);

    expect(screen.getByTestId('forward-privacidade-aviso')).toHaveTextContent('dado pessoal');
    fireEvent.click(botaoEncaminhar());

    expect(fwd.handleForward).toHaveBeenCalledTimes(1);
  });

  it('seleção mista: o pior arquivo manda, e os motivos de todos aparecem', () => {
    montar([
      item('logo-cliente.png'),
      { ...item('rg_do_cliente.pdf'), id: 'item-2' },
    ]);

    const aviso = screen.getByTestId('forward-privacidade-aviso');
    expect(aviso).toHaveTextContent('rg_do_cliente.pdf');
    expect(aviso).toHaveTextContent('PDF/Office');

    fireEvent.click(botaoEncaminhar());
    expect(fwd.handleForward).not.toHaveBeenCalled();
  });
});
