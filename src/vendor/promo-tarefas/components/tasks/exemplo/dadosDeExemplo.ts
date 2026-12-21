/**
 * Dados de DEMONSTRAÇÃO da tela de exemplo (RB-002). Existem só para a tela
 * mostrar o quadro, a lista e a agenda sem banco; ficam datados em relação a
 * `agora` para o prazo em horas úteis fazer sentido em qualquer dia. Um sistema
 * real não usa isto: passa os cartões e as colunas da própria fonte.
 */
import { somarHorasUteis, type FeriadoEntrada } from '../../../hooks/tasks/horasUteis';
import type { ColunaConfig } from '../../../hooks/tasks/colunasPorTime';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';

export const NOMES_EXEMPLO: Record<string, string> = { ana: 'Ana Souza', bia: 'Bia Lima', caio: 'Caio Prado' };

/** Colunas de um time de Compras (diferentes das 5 padrão: tem "Cotando" com teto de 4). */
export function colunasDeExemplo(quadroId = 'q-compras'): ColunaConfig[] {
  const c = (id: string, nome: string, status: ColunaConfig['status'], posicao: number, limite_cartoes: number | null = null): ColunaConfig =>
    ({ id, quadro_id: quadroId, nome, status, posicao, limite_cartoes, ativo: true });
  return [
    c('c-pedidos', 'Pedidos novos', 'todo', 0),
    c('c-cotando', 'Cotando', 'doing', 1, 4),
    c('c-fornecedor', 'Aguardando fornecedor', 'waiting', 2),
    c('c-fechado', 'Fechado', 'done', 3),
  ];
}

export function itensDeExemplo(agora: Date, feriados: readonly FeriadoEntrada[] = []): WorkItemEquipe[] {
  const iso = (d: Date) => d.toISOString();
  const em = (horasUteis: number) => iso(somarHorasUteis(agora, horasUteis, { feriados }));
  const criada = iso(agora);
  const base = (id: string, title: string, over: Partial<WorkItemEquipe>): WorkItemEquipe => ({
    id, title, description: null, status: 'todo', priority: 'medium', due_date: null, remind_at: null, notified_at: null,
    waiting_reason: null, position: 0, started_at: null, status_changed_at: criada, completed_at: null, contact_id: null,
    created_by: 'ana', assigned_to: 'ana', created_at: criada, updated_at: criada, time_id: 'compras',
    quadro_id: 'q-compras', ...over,
  });
  return [
    base('e1', 'Cotação de 500 canetas metálicas', { priority: 'high', due_date: em(8), sla_horas_uteis: 8, assigned_to: 'ana',
      checklist: [
        { id: 'e1a', item: 'Pedir 3 orçamentos', obrigatorio: true, feito: true },
        { id: 'e1b', item: 'Conferir prazo de entrega', obrigatorio: true, feito: false },
        { id: 'e1c', item: 'Avisar o vendedor', obrigatorio: false, feito: false },
      ] }),
    base('e2', 'Cotação de squeezes (urgente)', { priority: 'urgent', status: 'doing', due_date: em(2), sla_horas_uteis: 8, assigned_to: 'bia' }),
    base('e3', 'Layout da sacola kraft', { status: 'doing', due_date: em(30), assigned_to: 'bia', recurrence_rule: 'weekly' }),
    base('e4', 'Resposta do fornecedor de cadernos', { status: 'waiting', waiting_reason: 'Aguardando tabela nova', due_date: em(14), assigned_to: 'caio' }),
    base('e5', 'Conferir NF da compra 4821', { priority: 'low', due_date: em(80), assigned_to: 'caio' }),
    base('e6', 'Reposição de brindes de feira', { priority: 'low', assigned_to: '' }),
    base('e7', 'Compra de mochilas fechada', { status: 'done', completed_at: criada, due_date: em(1), assigned_to: 'ana' }),
    base('e8', 'Pedido de amostras (venceu ontem)', { priority: 'high', due_date: iso(new Date(agora.getTime() - 26 * 3_600_000)), assigned_to: 'ana' }),
  ];
}
