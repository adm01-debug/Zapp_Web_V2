import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { KpiDefinitionHelp } from '../KpiDefinitionHelp';
import { KpiDictionaryDialog } from '../KpiDictionaryDialog';

describe('DASH-006 — ajuda e dicionário de indicadores na UI', () => {
  it('o ícone de ajuda existe para rótulo conhecido e carrega a definição', () => {
    render(<KpiDefinitionHelp label="Taxa Geral SLA" groupId="sla" />);
    expect(screen.getByTestId('kpi-help-taxa-geral-sla')).toBeInTheDocument();
    expect(screen.getByLabelText('Definição do indicador Taxa Geral SLA')).toBeInTheDocument();
  });

  it('sem definição no dicionário não renderiza ícone algum (nada de tooltip inventado)', () => {
    const { container } = render(<KpiDefinitionHelp label="Indicador Inventado" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('o dicionário abre pelo botão e lista grupo, unidade, numerador e denominador', () => {
    render(<KpiDictionaryDialog />);
    fireEvent.click(screen.getByRole('button', { name: 'Dicionário de indicadores' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Dicionário de indicadores')).toBeInTheDocument();

    const csat = within(dialog).getByTestId('kpi-dictionary-csat');
    expect(within(csat).getByText('CSAT')).toBeInTheDocument();
    expect(csat.textContent).toContain('Numerador:');
    expect(csat.textContent).toContain('Denominador:');
    expect(csat.textContent).toContain('Respostas de satisfação com nota maior ou igual a 4.');
  });

  it('a busca filtra e avisa quando nada corresponde', () => {
    render(<KpiDictionaryDialog />);
    fireEvent.click(screen.getByRole('button', { name: 'Dicionário de indicadores' }));

    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByLabelText('Buscar indicador');

    fireEvent.change(input, { target: { value: 'nps' } });
    expect(within(dialog).getByTestId('kpi-dictionary-nps')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('kpi-dictionary-csat')).toBeNull();

    fireEvent.change(input, { target: { value: 'zzz-nao-existe' } });
    expect(within(dialog).getByText(/Nenhum indicador corresponde/)).toBeInTheDocument();
  });
});