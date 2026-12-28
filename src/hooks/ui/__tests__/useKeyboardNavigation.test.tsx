import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useKeyboardNavigation } from '../useKeyboardNavigation';

const goBack = vi.fn();

function Tela({ children }: { children?: React.ReactNode }) {
  useKeyboardNavigation({ goBack, goForward: vi.fn(), setCurrentView: vi.fn(), canGoBack: true });
  return <>{children}</>;
}

describe('useKeyboardNavigation — Esc', () => {
  beforeEach(() => goBack.mockClear());

  it('volta de tela quando não há nada aberto', () => {
    render(<Tela />);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it('com janela aberta, fecha só a janela', () => {
    const onOpenChange = vi.fn();
    render(
      <Tela>
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogTitle>Novo contato</DialogTitle>
            <DialogDescription>Cadastro</DialogDescription>
          </DialogContent>
        </Dialog>
      </Tela>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(goBack).not.toHaveBeenCalled();
  });

  it.each(['menu', 'alertdialog', 'listbox'])('não volta de tela com %s que já fechou ao tratar o Esc', (role) => {
    render(<Tela />);
    const overlay = document.createElement('div');
    overlay.setAttribute('role', role);
    overlay.setAttribute('data-state', 'open');
    overlay.addEventListener('keydown', () => overlay.remove());
    document.body.appendChild(overlay);
    fireEvent.keyDown(overlay, { key: 'Escape' });
    expect(goBack).not.toHaveBeenCalled();
  });

  it('respeita o Esc já tratado por outro componente', () => {
    render(<Tela><button onKeyDown={(e) => e.preventDefault()}>x</button></Tela>);
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Escape' });
    expect(goBack).not.toHaveBeenCalled();
  });
});
