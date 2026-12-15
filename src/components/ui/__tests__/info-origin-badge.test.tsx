/**
 * IA-142 — selo padronizado de origem da informação.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { InfoOriginBadge, type InfoOrigin } from '../info-origin-badge';

const ROTULOS: Array<[InfoOrigin, string]> = [
  ['gerado', 'Gerado por IA'],
  ['calculado', 'Calculado por regra'],
  ['manual', 'Informado manualmente'],
  ['importado', 'Importado'],
];

describe('InfoOriginBadge', () => {
  it.each(ROTULOS)('origem %s mostra "%s"', (origin, rotulo) => {
    render(<InfoOriginBadge origin={origin} />);
    expect(screen.getByText(rotulo)).toBeInTheDocument();
  });

  it('aria-label traz rótulo, data e detalhe', () => {
    render(<InfoOriginBadge origin="calculado" at="2026-11-30T15:04:00" detail="Regra local de inatividade" />);
    expect(screen.getByLabelText('Calculado por regra — em 30/11/2026 às 15:04 — Regra local de inatividade')).toBeInTheDocument();
  });

  it('gatilho é botão nomeado (aria-label lido) e sem div aninhada', () => {
    const { container } = render(<InfoOriginBadge origin="gerado" detail="Resumo do modelo" />);
    const gatilho = screen.getByRole('button', { name: 'Gerado por IA — Resumo do modelo' });
    expect(gatilho).toHaveAttribute('type', 'button');
    expect(container.querySelector('span > div, button div')).toBeNull();
  });

  it('data inválida é omitida, sem quebrar', () => {
    render(<InfoOriginBadge origin="manual" at="não é data" />);
    expect(screen.getByLabelText('Informado manualmente')).toBeInTheDocument();
  });

  it('o detalhe abre pelo teclado (foco no selo)', async () => {
    render(<InfoOriginBadge origin="importado" detail="Planilha de contatos" />);
    fireEvent.focus(screen.getByLabelText('Importado — Planilha de contatos'));
    expect((await screen.findAllByText('Planilha de contatos')).length).toBeGreaterThan(0);
  });

  it('sem violações de acessibilidade (axe)', async () => {
    const { container } = render(<InfoOriginBadge origin="gerado" at={new Date('2026-11-30T15:04:00')} detail="Resumo gerado pelo modelo" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
