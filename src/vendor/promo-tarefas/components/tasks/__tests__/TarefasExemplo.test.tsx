/**
 * RB-002 — a tela de exemplo junta as 5 peças: quadro com as colunas do time,
 * raias, lote, filtros salvos, lista e agenda mostrando prazo em horas úteis.
 * Relógio fixo: sexta 04/12/2026, 16:00 em São Paulo.
 */
import { describe, it, expect } from 'vitest';
import { axe } from 'vitest-axe';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { TarefasExemplo } from '../exemplo/TarefasExemplo';
import { colunasDeExemplo } from '../exemplo/dadosDeExemplo';
import type { ArmazenamentoSimples } from '../../../hooks/tasks/quadroAvancado';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';

const agora = new Date('2026-12-04T16:00:00-03:00');

function item(over: Partial<WorkItemEquipe>): WorkItemEquipe {
  const t = agora.toISOString();
  return {
    id: 'x', title: 'Tarefa', description: null, status: 'todo', priority: 'medium', due_date: null, remind_at: null,
    notified_at: null, waiting_reason: null, position: 0, started_at: null, status_changed_at: t, completed_at: null,
    contact_id: null, created_by: 'ana', assigned_to: 'ana', created_at: t, updated_at: t, ...over,
  };
}

const itens = [
  // segunda 07/12 10:00 = 2 h (sexta) + 2 h (segunda) = 4 h úteis
  item({ id: 'a', title: 'Cotar canetas', due_date: '2026-12-07T10:00:00-03:00', priority: 'high',
    checklist: [{ id: 'i', item: 'Conferir', obrigatorio: true, feito: false }] }),
  item({ id: 'b', title: 'Layout sacola', status: 'doing', due_date: '2026-12-09T15:00:00-03:00', assigned_to: 'bia', recurrence_rule: 'weekly' }),
  item({ id: 'c', title: 'Sem prazo nenhum', assigned_to: '' }),
  item({ id: 'd', title: 'Já venceu', due_date: '2026-12-03T10:00:00-03:00', priority: 'urgent' }),
];

const memoria = (): ArmazenamentoSimples & { dados: Record<string, string> } => {
  const dados: Record<string, string> = {};
  return { dados, getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; } };
};

function montar(props: Partial<React.ComponentProps<typeof TarefasExemplo>> = {}) {
  return render(<TarefasExemplo agora={agora} itens={itens} colunas={colunasDeExemplo()} {...props} />);
}

describe('TarefasExemplo — quadro', () => {
  it('mostra as colunas configuradas do time, com o teto da coluna', () => {
    montar();
    expect(screen.getByRole('region', { name: 'Pedidos novos' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Cotando' })).getByText(/1\/4/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Aguardando fornecedor' })).toBeInTheDocument();
  });
  it('cartão mostra o prazo em horas úteis (fim de semana não conta) e o alerta', () => {
    montar();
    const a = screen.getByTestId('cartao-a');
    expect(within(a).getByText(/faltam 4h úteis/)).toBeInTheDocument();
    expect(a).toHaveAttribute('data-sla', 'warning');
    expect(within(a).getByText(/1 obrigatório\(s\) pendente\(s\)/)).toBeInTheDocument();
    expect(screen.getByTestId('cartao-d')).toHaveAttribute('data-sla', 'critical');
    expect(within(screen.getByTestId('cartao-d')).getByText(/atrasada há 16h úteis/)).toBeInTheDocument(); // qui 10h→18h = 8 h + sex 8h→16h = 8 h
    expect(within(screen.getByTestId('cartao-b')).getByText(/Recorrência: Semanal/)).toBeInTheDocument();
  });
  it('o feriado que o hospedeiro passa muda a conta (segunda feriado: 2 h úteis, só a sexta)', () => {
    montar({ feriados: ['2026-12-07'] });
    expect(within(screen.getByTestId('cartao-a')).getByText(/faltam 2h úteis/)).toBeInTheDocument();
  });
  it('raias por responsável', () => {
    montar();
    fireEvent.change(screen.getByLabelText('Raias'), { target: { value: 'responsavel' } });
    expect(screen.getByRole('region', { name: 'Raia Ana Souza' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Raia Bia Lima' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Raia Sem responsável' })).toBeInTheDocument();
  });
});

describe('TarefasExemplo — ações em lote', () => {
  it('mexe nos selecionados e avisa', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Selecionar Cotar canetas'));
    expect(screen.getByRole('toolbar', { name: 'Ações em lote' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mover para Fazendo/ }));
    expect(screen.getByRole('status')).toHaveTextContent('1 tarefa(s) atualizada(s).');
    expect(within(screen.getByRole('region', { name: 'Cotando' })).getByText('Cotar canetas')).toBeInTheDocument();
  });
  it('recusa o lote inteiro quando um cartão não pode (checklist obrigatório) e não altera nada', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Selecionar Cotar canetas'));
    fireEvent.click(screen.getByRole('button', { name: /Mover para Concluído/ }));
    expect(screen.getByRole('status')).toHaveTextContent(/Nada foi alterado.*Cotar canetas.*checklist/);
    expect(within(screen.getByRole('region', { name: 'Pedidos novos' })).getByText('Cotar canetas')).toBeInTheDocument();
  });
});

describe('TarefasExemplo — filtros salvos', () => {
  it('salva, aplica e remove; fica no armazenamento', () => {
    const arm = memoria();
    montar({ armazenamento: arm });
    fireEvent.change(screen.getByLabelText('Prioridade'), { target: { value: 'urgent' } });
    expect(screen.queryByText('Cotar canetas')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nome do filtro'), { target: { value: 'Só urgentes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar filtro' }));
    expect(JSON.parse(arm.dados['promo-tarefas:filtros-salvos'])[0]).toMatchObject({ nome: 'Só urgentes', filtros: { prio: 'urgent' } });

    fireEvent.change(screen.getByLabelText('Prioridade'), { target: { value: 'all' } });
    expect(screen.getByText('Cotar canetas')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('list', { name: 'Filtros salvos' })).getByText('Só urgentes'));
    expect(screen.queryByText('Cotar canetas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remover filtro Só urgentes' }));
    expect(screen.queryByRole('list', { name: 'Filtros salvos' })).not.toBeInTheDocument();
    expect(JSON.parse(arm.dados['promo-tarefas:filtros-salvos'])).toEqual([]);
  });
  it('sem nome não salva', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar filtro' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dê um nome ao filtro.');
  });
});

describe('TarefasExemplo — lista e agenda', () => {
  it('lista: prazo em horas úteis e a régua da Parte 5.11', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    const a = screen.getByTestId('linha-a');
    expect(within(a).getByText('faltam 4h úteis')).toBeInTheDocument();
    expect(within(a).getByText('Esta semana')).toBeInTheDocument(); // 3 dias de calendário até o prazo
    expect(within(screen.getByTestId('linha-d')).getByText('Vencido')).toBeInTheDocument(); // venceu há 1 dia
  });
  it('agenda: agrupa por dia (fuso do expediente) com hora e horas úteis restantes', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Agenda' }));
    const dia = screen.getByRole('region', { name: 'Dia 2026-12-07' });
    expect(within(dia).getByTestId('agenda-a')).toHaveTextContent('10:00');
    expect(within(dia).getByTestId('agenda-a')).toHaveTextContent('faltam 4h úteis');
    expect(screen.getByRole('region', { name: 'Sem prazo' })).toBeInTheDocument();
  });
});

describe('TarefasExemplo — acessibilidade', () => {
  it('quadro, lista e agenda sem violações do axe', async () => {
    const { container } = montar();
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole('button', { name: 'Agenda' }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
