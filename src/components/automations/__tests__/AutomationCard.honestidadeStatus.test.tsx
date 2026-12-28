import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AutomationCard } from '../AutomationCard';
import type { AutomationRow } from '../useAutomations';

/**
 * O motor de execução EXISTE e está ligado em produção desde a migration
 * `20261205170000_l05_l06_executores_automacao_followup.sql`:
 *   - `trg_run_automations_on_inbound` em `messages` dispara `new_message`,
 *     `keyword` e `business_hours`;
 *   - `trg_run_automations_on_tag_added` em `contacts` dispara `tag_added`;
 *   - o cron `automations-time-inactive-15min` cobre `time_inactive`.
 *
 * Até esta mudança o card dizia "Configurada" com o title "execução automática
 * ainda não está disponível" — texto escrito antes do motor e que passou a
 * mentir: o operador lia que nada rodava enquanto os gatilhos rodavam. O status
 * agora diz Ativa/Pausada, que é o que o banco faz com `is_active`.
 */

function buildAutomation(overrides: Partial<AutomationRow> = {}): AutomationRow {
  return {
    id: 'auto-1',
    name: 'Boas-vindas',
    description: 'Mensagem automática de boas-vindas',
    is_active: true,
    trigger_type: 'new_message',
    trigger_config: {},
    actions: [],
    created_by: 'u1',
    last_triggered_at: null,
    trigger_count: 0,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

const noop = () => {};

function renderCard(automation: AutomationRow, onHistory?: () => void) {
  return render(
    <AutomationCard
      automation={automation}
      onToggle={noop}
      onEdit={noop}
      onDelete={noop}
      onDuplicate={noop}
      onHistory={onHistory}
    />
  );
}

describe('AutomationCard — status reflete o motor que roda de verdade', () => {
  it('is_active=true mostra "Ativa" e não o antigo "Configurada"', () => {
    renderCard(buildAutomation({ is_active: true }));

    expect(screen.getByText('Ativa')).toBeTruthy();
    expect(screen.queryByText('Configurada')).toBeNull();
  });

  it('is_active=false mostra "Pausada"', () => {
    renderCard(buildAutomation({ is_active: false }));

    expect(screen.getByText('Pausada')).toBeTruthy();
    expect(screen.queryByText('Ativa')).toBeNull();
  });

  it('o title do badge ativo diz que os gatilhos do banco executam a automação', () => {
    renderCard(buildAutomation({ is_active: true }));

    expect(screen.getByText('Ativa').getAttribute('title')).toMatch(/gatilhos do banco executam/i);
  });

  it('o title do badge pausado diz que os gatilhos ignoram a automação', () => {
    renderCard(buildAutomation({ is_active: false }));

    expect(screen.getByText('Pausada').getAttribute('title')).toMatch(/gatilhos ignoram/i);
  });

  it('nenhum texto do card promete que a execução automática não existe', () => {
    const { container } = renderCard(buildAutomation({ is_active: true }));

    expect(container.innerHTML).not.toMatch(/ainda não está disponível/i);
  });

  it('sem onHistory o botão de histórico não aparece (RLS só libera admin/supervisor)', () => {
    renderCard(buildAutomation());

    expect(screen.queryByLabelText(/Histórico de/i)).toBeNull();
  });

  it('com onHistory o botão aparece e chama o callback da automação clicada', () => {
    const abrir = vi.fn();
    renderCard(buildAutomation({ name: 'Boas-vindas' }), abrir);

    const botao = screen.getByLabelText('Histórico de Boas-vindas');
    botao.click();

    expect(abrir).toHaveBeenCalledTimes(1);
  });
});
