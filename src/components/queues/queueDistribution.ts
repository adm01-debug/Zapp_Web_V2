export type QueueDistribution = 'least_busy' | 'round_robin' | 'skill';

/**
 * DIST-CFG / PAR-077 — métodos que o banco aplica por fila (`queue_pick_agent`,
 * CHECK `queues_distribution_check`). Só estes três valores são aceitos.
 */
export const QUEUE_DISTRIBUTIONS: { value: QueueDistribution; label: string; help: string }[] = [
  { value: 'least_busy', label: 'Menos ocupado (padrão)', help: 'Vai para o atendente com menos conversas atribuídas.' },
  {
    value: 'round_robin',
    label: 'Rodízio (round-robin)',
    help: 'Alterna entre os atendentes da fila, começando por quem recebeu há mais tempo.',
  },
  {
    value: 'skill',
    label: 'Por habilidade',
    help: 'Só atendentes com todas as habilidades exigidas pela fila. Sem habilidades cadastradas na fila, funciona como "menos ocupado".',
  },
];
