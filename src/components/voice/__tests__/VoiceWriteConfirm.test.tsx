import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VoiceWriteConfirm } from '@/components/voice/VoiceWriteConfirm';
import type { EscritaPendente } from '@/hooks/voice/acaoDeEscritaDeVoz';

const TRANSFER: EscritaPendente = {
  fonte: 'assign_conversation', contactId: 'c-1', nomeDaConversa: 'Maria Silva', alvo: 'Ana',
};
const NOTA: EscritaPendente = {
  fonte: 'create_note', contactId: 'c-1', nomeDaConversa: 'Maria Silva', alvo: 'pediu 10% de desconto',
};

describe('VoiceWriteConfirm', () => {
  it('fica fechado quando não há nada pendente', () => {
    render(<VoiceWriteConfirm pendente={null} gravando={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('mostra exatamente o que vai acontecer na transferência', () => {
    render(<VoiceWriteConfirm pendente={TRANSFER} gravando={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Transferir conversa')).toBeInTheDocument();
    expect(screen.getByText('Transferir a conversa de Maria Silva para Ana?')).toBeInTheDocument();
  });

  it('mostra o texto da nota que será gravada', () => {
    render(<VoiceWriteConfirm pendente={NOTA} gravando={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Gravar nota')).toBeInTheDocument();
    expect(
      screen.getByText('Gravar esta nota na conversa de Maria Silva: "pediu 10% de desconto"?'),
    ).toBeInTheDocument();
  });

  it('só grava no clique em Confirmar', () => {
    const onConfirm = vi.fn();
    render(<VoiceWriteConfirm pendente={TRANSFER} gravando={false} onConfirm={onConfirm} onCancel={vi.fn()} />);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Cancelar não grava', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<VoiceWriteConfirm pendente={NOTA} gravando={false} onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('durante a gravação os dois botões travam, para não gravar duas vezes', () => {
    render(<VoiceWriteConfirm pendente={NOTA} gravando onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Gravando…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });

  it('Esc cancela quando não está gravando', () => {
    const onCancel = vi.fn();
    render(<VoiceWriteConfirm pendente={NOTA} gravando={false} onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });

  it('Esc NAO cancela durante a gravação (o operador não pode achar que parou)', () => {
    const onCancel = vi.fn();
    render(<VoiceWriteConfirm pendente={NOTA} gravando onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });
});
