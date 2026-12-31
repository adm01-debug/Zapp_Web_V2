import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const f = vi.hoisted(() => ({ mutate: vi.fn(), error: vi.fn(), success: vi.fn() }));

vi.mock('sonner', () => ({ toast: { error: f.error, success: f.success } }));
vi.mock('@/hooks/integrations/useTalkXSettings', () => ({
  useTalkXSettingUpdate: () => ({ mutate: f.mutate, isPending: false }),
}));

import { TalkXHelpContactsCard } from './TalkXHelpContactsCard';

const linhas = (support: unknown = {}) => [
  { key: 'support_contact', value: support, description: null },
  { key: 'specialist_contact', value: {}, description: null },
];

beforeEach(() => vi.clearAllMocks());

describe('X191 — cadastro dos contatos da Ajuda', () => {
  it('recusa número incompleto e salva o contato válido', () => {
    render(<TalkXHelpContactsCard settings={linhas()} />);
    const suporte = within(screen.getByRole('form', { name: 'Suporte' }));

    fireEvent.change(suporte.getByLabelText('Destino'), { target: { value: '91234-5678' } });
    fireEvent.click(suporte.getByRole('button', { name: 'Salvar' }));
    expect(f.mutate).not.toHaveBeenCalled();
    expect(f.error).toHaveBeenCalledWith(expect.stringMatching(/código do país/));

    fireEvent.change(suporte.getByLabelText('Destino'), { target: { value: '55 11 91234-5678' } });
    fireEvent.change(suporte.getByLabelText('Horário de atendimento'), { target: { value: '8h às 18h' } });
    fireEvent.click(suporte.getByRole('button', { name: 'Salvar' }));
    const [{ key, raw }] = f.mutate.mock.calls[0] as [{ key: string; raw: string }];
    expect(key).toBe('support_contact');
    expect(JSON.parse(raw)).toEqual({ canal: 'whatsapp', destino: '55 11 91234-5678', horario: '8h às 18h' });
  });

  it('remove um contato já cadastrado', () => {
    render(<TalkXHelpContactsCard settings={linhas({ canal: 'email', destino: 'a@b.com' })} />);
    fireEvent.click(within(screen.getByRole('form', { name: 'Suporte' })).getByRole('button', { name: 'Remover' }));
    expect(f.mutate).toHaveBeenCalledWith({ key: 'support_contact', raw: '{}' }, expect.anything());
  });

  it('sem as linhas no banco avisa e não deixa salvar (o UPDATE não gravaria nada)', () => {
    render(<TalkXHelpContactsCard settings={[]} />);
    expect(screen.getByText(/ainda não foi liberado/)).toBeTruthy();
    for (const botao of screen.getAllByRole('button', { name: 'Salvar' })) expect(botao).toBeDisabled();
  });
});
