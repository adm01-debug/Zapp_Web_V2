import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import type { SearchMyCallsRow } from '@/hooks/calls/useMyCalls';
import { CallRowMobile } from '../CallRowMobile';

/** T77 — linha compacta do histórico para celular. */

const base = {
  peer_name: 'Ana',
  contact_name: null,
  peer_number: '5511999999999',
  contact_phone: '5511999999999',
  contact_avatar_url: null,
  channel: 'voip',
  direction: 'outbound',
  status: 'ended',
  started_at: '2026-10-05T14:00:00-03:00',
  answered_at: '2026-10-05T14:00:05-03:00',
  ended_at: '2026-10-05T14:01:05-03:00',
  talk_seconds: 60,
  recording_status: null,
};
const row = { ...base, id: 'call-1' } as unknown as SearchMyCallsRow;
const outra = { ...base, id: 'call-2', peer_name: 'Bruno' } as unknown as SearchMyCallsRow;

function renderLista(props: Partial<Parameters<typeof CallRowMobile>[0]> = {}, linhas = [row]) {
  const onSelecionar = vi.fn();
  const onLimparSelecao = vi.fn();
  const onLigarDeVolta = vi.fn();
  const utils = render(
    <ul aria-label="Histórico de chamadas">
      {linhas.map((r) => (
        <CallRowMobile
          key={r.id}
          row={r}
          selecionada={false}
          onSelecionar={onSelecionar}
          onLimparSelecao={onLimparSelecao}
          onLigarDeVolta={onLigarDeVolta}
          {...props}
        />
      ))}
    </ul>,
  );
  return { ...utils, onSelecionar, onLimparSelecao, onLigarDeVolta };
}

describe('CallRowMobile (T77)', () => {
  it('mostra contato, resultado e duração e seleciona pelo botão da linha', () => {
    const { onSelecionar } = renderLista();
    const botao = screen.getByTestId('tel-row-mobile-select');

    expect(botao.tagName).toBe('BUTTON');
    expect(botao).toHaveAttribute('type', 'button');
    expect(botao).toHaveTextContent('Ana');
    expect(botao).toHaveTextContent('01:00');
    expect(botao).not.toHaveAttribute('aria-current');

    fireEvent.click(botao);
    expect(onSelecionar).toHaveBeenCalledWith('call-1');
  });

  it('"Ligar de volta" chama o callback sem selecionar a linha', () => {
    const { onSelecionar, onLigarDeVolta } = renderLista();

    fireEvent.click(screen.getByRole('button', { name: /Ligar de volta para Ana/i }));

    expect(onLigarDeVolta).toHaveBeenCalledWith(row);
    expect(onSelecionar).not.toHaveBeenCalled();
  });

  it('linha selecionada: aria-current e Esc limpa a seleção (T68)', () => {
    const { onLimparSelecao } = renderLista({ selecionada: true });
    const botao = screen.getByTestId('tel-row-mobile-select');

    expect(botao).toHaveAttribute('aria-current', 'true');
    fireEvent.keyDown(botao, { key: 'Escape' });
    expect(onLimparSelecao).toHaveBeenCalledOnce();
  });

  it('Esc numa linha não selecionada não limpa nada', () => {
    const { onLimparSelecao } = renderLista();
    fireEvent.keyDown(screen.getByTestId('tel-row-mobile-select'), { key: 'Escape' });
    expect(onLimparSelecao).not.toHaveBeenCalled();
  });

  it('setas andam entre as linhas sem wrap (T76)', () => {
    renderLista({}, [row, outra]);
    const [primeira, segunda] = screen.getAllByTestId('tel-row-mobile-select');

    primeira.focus();
    fireEvent.keyDown(primeira, { key: 'ArrowDown' });
    expect(segunda).toHaveFocus();
    fireEvent.keyDown(segunda, { key: 'ArrowDown' });
    expect(segunda).toHaveFocus();
    fireEvent.keyDown(segunda, { key: 'ArrowUp' });
    expect(primeira).toHaveFocus();
  });

  it('sem gravação disponível não há botão de ouvir; com gravação há', () => {
    const { unmount } = renderLista();
    expect(screen.queryByTestId('tel-row-play')).toBeNull();
    unmount();

    renderLista({ row: { ...row, recording_status: 'available' } as SearchMyCallsRow });
    expect(within(screen.getByTestId('tel-row-mobile')).getByRole('button', { name: 'Ouvir gravação' })).toBeInTheDocument();
  });

  it('não tem violações de acessibilidade', async () => {
    const { container } = renderLista({ selecionada: true }, [row, outra]);
    expect(await axe(container)).toHaveNoViolations();
  });
});
