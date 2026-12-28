import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AutomationCard } from '../AutomationCard';
import type { AutomationRow } from '../useAutomations';

/**
 * O motor de execução de automações existe desde a migration L-05
 * (`supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql`):
 * `run_automations` aplica as `actions` e é disparada pelos triggers
 * `trg_run_automations_on_inbound` (new_message/keyword/business_hours),
 * `trg_run_automations_on_tag_added` (tag_added) e pelo cron
 * `automations-time-inactive-15min` (time_inactive).
 *
 * Enquanto o motor não existia, o card dizia "Configurada / execução automática
 * ainda não está disponível" para não prometer o que não acontecia. Depois do L-05
 * essa frase virou o erro oposto, e mais caro: o usuário lê "ainda não disponível",
 * acha que está mexendo num rascunho inofensivo e a automação dispara mensagem para
 * o cliente. Estes testes travam a afirmação no estado REAL.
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

describe('AutomationCard — status reflete o motor real (L-05)', () => {
  it('automação com is_active=true é "Ativa" (o motor dispara de verdade)', () => {
    render(
      <AutomationCard
        automation={buildAutomation({ is_active: true })}
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onDuplicate={noop}
      />
    );

    expect(screen.getByText('Ativa')).toBeTruthy();
    // A frase do período sem motor não pode voltar: hoje ela mente.
    expect(screen.queryByText('Configurada')).toBeNull();
  });

  it('automação com is_active=false é "Pausada"', () => {
    render(
      <AutomationCard
        automation={buildAutomation({ is_active: false })}
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onDuplicate={noop}
      />
    );

    expect(screen.getByText('Pausada')).toBeTruthy();
    expect(screen.queryByText('Ativa')).toBeNull();
  });

  it('o title da automação ligada avisa que ela dispara sozinha', () => {
    render(
      <AutomationCard
        automation={buildAutomation({ is_active: true })}
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onDuplicate={noop}
      />
    );

    const title = screen.getByText('Ativa').getAttribute('title') ?? '';
    expect(title).toMatch(/gatilhos do banco executam/i);
    expect(title).not.toMatch(/ainda não está disponível/i);
  });

  it('o title da automação pausada diz que nenhum gatilho a dispara', () => {
    render(
      <AutomationCard
        automation={buildAutomation({ is_active: false })}
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onDuplicate={noop}
      />
    );

    const title = screen.getByText('Pausada').getAttribute('title') ?? '';
    expect(title).toMatch(/gatilhos ignoram esta automa/i);
    expect(title).not.toMatch(/ainda não está disponível/i);
  });
});
