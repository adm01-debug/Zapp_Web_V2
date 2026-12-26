/**
 * A porta das edges para o banco. As regras moram nas funções SQL da
 * migration-modelo (`tarefas_processar_evento`, `tarefas_api_listar`,
 * `tarefas_api_atualizar`): as implementações aqui só chamam essas funções.
 */
export interface EventoRecebido {
  evento_id: string;
  tipo: string;
  origem: string | null;
  dados: Record<string, unknown>;
}

export interface ResultadoDoEvento {
  repetido: boolean;
  criadas: string[];
  concluidas: string[];
  /** A-05: tarefas criadas FORA da coluna pedida pela regra, porque ela estava cheia. */
  retidas?: Array<{ tarefa_id: string; coluna_id: string; motivo: 'coluna_cheia' }>;
  /**
   * 0.23.0: nada neste sistema usa o tipo (regra ativa, robô ou espelho). O evento fica
   * guardado com esse motivo e volta quando a regra existir (`tarefa_inbox_sem_tratador`).
   */
  sem_tratador?: boolean;
  /** 0.23.0: regra `para_cada` cuja lista não veio no evento (ex.: pedido.formalizado v1, sem itens). */
  avisos?: Array<{ regra_id: string; motivo: 'lista_ausente'; campo: string }>;
  /** A-08..A-10: o que o evento colaborador.*, ferias.*, acesso.* ou singu.carteira.transferida gravou. */
  aplicado?: Record<string, unknown>;
  /** A-08: tarefas que ficaram na fila porque o papel pedido está vago, e a tarefa "definir responsável". */
  papeis_vagos?: Array<{ tarefa_id: string; papel: string; vaga_tarefa_id: string }>;
  /** A-08: tarefas de papel vago que fecharam porque o papel ganhou ocupante. */
  vagas_fechadas?: string[];
  /** A-22: robôs de "mover por evento" que o evento acionou (ou nada_a_mover, sem tarefa aberta). */
  robos?: Array<{ robo_id: string; tarefa_id?: string; execucao_id?: string; status?: string | null; repetido?: boolean; nada_a_mover?: boolean; motivo?: string }>;
}

export interface ResultadoAtualizacao {
  ok: boolean;
  erro?:
    | 'nao_encontrada' | 'versao_desatualizada' | 'campo_nao_permitido' | 'campo_travado'
    | 'conclusao_por_evento' | 'checklist_obrigatorio'
    | 'coluna_cheia' | 'limite_por_pessoa' | 'coluna_incoerente'
    | 'motivo_cancelamento_obrigatorio' | 'motivo_cancelamento_invalido' | 'resultado_obrigatorio';
  versao?: number;
  campo?: string;
}

export interface BancoTarefas {
  processarEvento(evento: EventoRecebido): Promise<ResultadoDoEvento>;
  listar(filtro: { responsavel_id: string; desde_seq?: number }): Promise<unknown>;
  atualizar(pedido: {
    tarefa_id: string;
    versao: number;
    patch: Record<string, unknown>;
    autor_id: string;
  }): Promise<ResultadoAtualizacao>;
}

/** Erros de trava levantados pelos gatilhos (hint do `raise`) viram resposta, não 500. */
export function travaDoErro(erro: unknown): ResultadoAtualizacao['erro'] | null {
  const texto = JSON.stringify(erro ?? '') + String((erro as { message?: string })?.message ?? '');
  if (texto.includes('conclusao_por_evento') || texto.includes('só conclui pelo evento')) return 'conclusao_por_evento';
  if (texto.includes('checklist_obrigatorio') || texto.includes('item obrigatório pendente')) return 'checklist_obrigatorio';
  // A-05 (tarefas_conferir_coluna): a API responde recusa (422), não falha 500.
  if (texto.includes('coluna_cheia')) return 'coluna_cheia';
  if (texto.includes('limite_por_pessoa')) return 'limite_por_pessoa';
  if (texto.includes('coluna_incoerente')) return 'coluna_incoerente';
  // A-04 / A-06 (tarefas_conferir_fechamento): cancelar sem motivo da lista e
  // concluir sem o resultado que o quadro exige também são recusa (422).
  if (texto.includes('motivo_cancelamento_obrigatorio')) return 'motivo_cancelamento_obrigatorio';
  if (texto.includes('motivo_cancelamento_invalido')) return 'motivo_cancelamento_invalido';
  if (texto.includes('resultado_obrigatorio')) return 'resultado_obrigatorio';
  return null;
}
