import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AutomationExecutionsDialog } from '../AutomationExecutionsDialog';
import type { AutomationRow } from '../useAutomations';
import type { AutomationExecutionRow } from '@/hooks/automations/useAutomationExecutions';

/**
 * O histórico é a única tela de `automation_executions`. Ela precisa mostrar o
 * que o `run_automations` registrou — inclusive as ações PULADAS com o motivo,
 * que é o que diz ao operador o que consertar — e distinguir "nunca executou"
 * de "não consegui ler" (RLS/erro), sem vazar nome de tabela nem de policy.
 */

const estado = vi.hoisted(() => ({
  atual: { data: [] as unknown[], isLoading: false, error: null as unknown },
}));

vi.mock('@/hooks/automations/useAutomationExecutions', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/automations/useAutomationExecutions')>();
  return { ...real, useAutomationExecutions: () => estado.atual };
});

const automacao: AutomationRow = {
  id: 'auto-1',
  name: 'Boas-vindas',
  description: null,
  is_active: true,
  trigger_type: 'keyword',
  trigger_config: {},
  actions: [],
  created_by: null,
  last_triggered_at: null,
  trigger_count: 0,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

function execucao(overrides: Partial<AutomationExecutionRow> = {}): AutomationExecutionRow {
  return {
    id: 'exec-1',
    automation_id: 'auto-1',
    contact_id: 'c1',
    trigger_type: 'keyword',
    event_key: 'msg-1',
    matched_keyword: 'orçamento',
    actions_planned: [],
    actions_applied: ['send_message:m1'],
    actions_skipped: [],
    error: null,
    created_at: '2026-12-16T13:45:00.000Z',
    contact: { name: 'Maria', phone: '5511999' },
    ...overrides,
  };
}

function abrir() {
  return render(<AutomationExecutionsDialog open onOpenChange={() => {}} automation={automacao} />);
}

beforeEach(() => {
  estado.atual = { data: [], isLoading: false, error: null };
});

describe('AutomationExecutionsDialog', () => {
  it('lista a execução com contato, gatilho, palavra que casou e ação aplicada', () => {
    estado.atual = { data: [execucao()], isLoading: false, error: null };
    abrir();

    expect(screen.getByText('Maria')).toBeTruthy();
    expect(screen.getByText('Palavra-chave')).toBeTruthy();
    expect(screen.getByText('palavra: orçamento')).toBeTruthy();
    expect(screen.getByText('Enviar Mensagem')).toBeTruthy();
  });

  it('mostra a ação pulada COM o motivo que veio do banco', () => {
    estado.atual = {
      data: [execucao({ actions_applied: [], actions_skipped: ['add_tag: tag nao informada'] })],
      isLoading: false,
      error: null,
    };
    abrir();

    expect(screen.getByText('Puladas')).toBeTruthy();
    expect(screen.getByText(/tag nao informada/)).toBeTruthy();
  });

  it('mostra o erro registrado na execução', () => {
    estado.atual = {
      data: [execucao({ error: 'close_conversation: conversa ja encerrada' })],
      isLoading: false,
      error: null,
    };
    abrir();

    expect(screen.getByText('close_conversation: conversa ja encerrada')).toBeTruthy();
  });

  it('sem contato legível não inventa nome', () => {
    estado.atual = { data: [execucao({ contact: null })], isLoading: false, error: null };
    abrir();

    expect(screen.getByText('Contato não disponível')).toBeTruthy();
  });

  it('cai no telefone quando o contato não tem nome', () => {
    estado.atual = {
      data: [execucao({ contact: { name: null, phone: '5511999' } })],
      isLoading: false,
      error: null,
    };
    abrir();

    expect(screen.getByText('5511999')).toBeTruthy();
  });

  it('execução sem ação nenhuma diz isso em vez de ficar em branco', () => {
    estado.atual = {
      data: [execucao({ actions_applied: [], actions_skipped: [] })],
      isLoading: false,
      error: null,
    };
    abrir();

    expect(screen.getByText('Nenhuma ação registrada nesta execução.')).toBeTruthy();
  });

  it('lista vazia mostra o estado "nenhuma execução ainda"', () => {
    abrir();

    expect(screen.getByText('Nenhuma execução ainda')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('carregando não mostra nem lista nem vazio', () => {
    estado.atual = { data: [], isLoading: true, error: null };
    abrir();

    expect(screen.queryByText('Nenhuma execução ainda')).toBeNull();
  });

  it('erro de acesso aparece como alerta e NÃO como "nenhuma execução"', () => {
    estado.atual = {
      data: [],
      isLoading: false,
      error: { code: '42501', message: 'permission denied for table automation_executions' },
    };
    abrir();

    const alerta = screen.getByRole('alert');
    expect(alerta.textContent).toMatch(/Acesso negado/i);
    expect(screen.queryByText('Nenhuma execução ainda')).toBeNull();
  });

  it('a mensagem de erro não vaza nome de tabela nem de policy', () => {
    estado.atual = {
      data: [],
      isLoading: false,
      error: { code: '42501', message: 'permission denied for table automation_executions' },
    };
    abrir();

    expect(screen.getByRole('alert').textContent).not.toMatch(/automation_executions|policy/i);
  });

  it('o título diz de qual automação é o histórico e qual é o teto de linhas', () => {
    abrir();

    expect(screen.getByText(/Boas-vindas/)).toBeTruthy();
    expect(screen.getByText(/50 execuções/)).toBeTruthy();
  });
});
