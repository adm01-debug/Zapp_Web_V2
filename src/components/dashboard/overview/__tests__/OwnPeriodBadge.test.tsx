import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Target } from 'lucide-react';
import { SectionHeader } from '../DashboardCard';
import { OwnPeriodBadge } from '../OwnPeriodBadge';
import { RecentActivityCard } from '../RecentActivityCard';

/** Etapa 028 — cartões que não seguem o filtro do topo dizem isso no próprio cabeçalho. */
describe('OwnPeriodBadge', () => {
  it('mostra o texto curto e explica o que fica fora do filtro (tooltip e leitor de tela)', () => {
    render(<OwnPeriodBadge label="Período próprio" detail="Usa o seletor deste cartão." />);
    const selo = screen.getByTestId('own-period-badge');
    expect(selo).toHaveTextContent('Período próprio');
    expect(selo).toHaveAttribute('title', 'Usa o seletor deste cartão.');
    expect(selo).toHaveTextContent('Usa o seletor deste cartão.');
  });

  it('SectionHeader põe o selo ao lado do título e não o renderiza quando não há selo', () => {
    const { rerender } = render(<SectionHeader icon={Target} title="Metas" tileSize={44} />);
    expect(screen.queryByTestId('own-period-badge')).not.toBeInTheDocument();

    rerender(
      <SectionHeader icon={Target} title="Metas" tileSize={44} badge={<OwnPeriodBadge label="Sempre hoje" detail="x" />} />,
    );
    expect(screen.getByText('Metas').parentElement).toContainElement(screen.getByTestId('own-period-badge'));
  });

  it('Atividade Recente avisa que não segue o filtro do topo', () => {
    render(<RecentActivityCard items={[]} />);
    expect(screen.getByTestId('own-period-badge')).toHaveTextContent('Fora do filtro');
  });
});
