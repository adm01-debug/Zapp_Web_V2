import type { WorkItemEquipe } from '../workItemExtra.types';

/** Cartão-base dos testes das peças do RB-002. */
export function cartao(over: Partial<WorkItemEquipe> = {}): WorkItemEquipe {
  return {
    id: 't1', title: 'Cotar caneta', description: null, status: 'todo', priority: 'medium',
    due_date: null, remind_at: null, notified_at: null, waiting_reason: null, position: 0,
    started_at: null, status_changed_at: '2026-12-01T12:00:00.000Z', completed_at: null,
    contact_id: null, created_by: 'ana', assigned_to: 'ana',
    created_at: '2026-12-01T12:00:00.000Z', updated_at: '2026-12-01T12:00:00.000Z',
    ...over,
  };
}
