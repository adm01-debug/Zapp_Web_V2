/**
 * Excluir departamento — `public.delete_department(p_department_id, p_move_to)`.
 *
 * A RPC existe no banco oficial, é `SECURITY DEFINER`, barra quem não é admin
 * (42501), grava em `department_audit_logs` e em `audit_logs`, e NENHUMA tela a
 * chamava: para apagar um departamento era preciso rodar SQL. Pior, ela faz coisa
 * que SQL solto não faz com segurança — move pessoas e conversas para outro
 * departamento desligando só o gatilho de `updated_at` dentro da mesma transação,
 * e recusa antes do DML quando os dois lados já têm conversa de departamento
 * (o índice `idx_team_conversations_dept_unique` admite uma só).
 *
 * O contrato tem DUAS formas de recusa, e a tela precisa das duas:
 * - retorno `{ ok:false, error:'department_in_use', members, conversations, queues }`
 *   quando há dependentes e nenhum destino: não é erro, é o convite a escolher
 *   para onde mover;
 * - `RAISE EXCEPTION` para o resto (`not_authorized`, `department_not_found`,
 *   `invalid_move_target`, `move_target_not_found`,
 *   `move_target_already_has_department_conversation`).
 */
import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/** Departamento tem gente/fila/conversa e nenhum destino foi escolhido. */
export interface DepartamentoEmUso {
  tipo: 'em-uso';
  membros: number;
  conversas: number;
  filas: number;
}

export interface DepartamentoExcluido {
  tipo: 'excluido';
  nome: string | null;
  membrosMovidos: number;
  conversasMovidas: number;
}

export interface ExclusaoRecusada {
  tipo: 'erro';
  mensagem: string;
}

export type ResultadoDeExclusao = DepartamentoExcluido | DepartamentoEmUso | ExclusaoRecusada;

/** Mensagens das recusas que a RPC levanta como exceção. */
const MENSAGENS: Record<string, string> = {
  not_authenticated: 'Sua sessão expirou. Entre de novo para excluir o departamento.',
  not_authorized: 'Só administrador pode excluir departamento.',
  department_not_found: 'Este departamento não existe mais. Atualize a lista.',
  invalid_move_target: 'O destino não pode ser o próprio departamento que você está excluindo.',
  move_target_not_found: 'O departamento de destino não existe mais. Escolha outro.',
  move_target_already_has_department_conversation:
    'Os dois departamentos têm conversa de equipe própria e só uma pode existir por departamento. Mova ou encerre a conversa de um deles antes.',
};

const GENERICA = 'Não foi possível excluir o departamento. Tente de novo.';

function inteiro(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return Math.trunc(valor);
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return 0;
}

/**
 * Mensagem da recusa. O `message` do erro do PostgREST traz o texto do
 * `RAISE EXCEPTION` (ex.: "not_authorized"), às vezes com prefixo; casar por
 * conteúdo evita depender do formato exato do driver.
 */
export function mensagemDaExclusao(erro: unknown): string {
  const texto = [
    (erro as { message?: unknown } | null)?.message,
    (erro as { details?: unknown } | null)?.details,
    (erro as { hint?: unknown } | null)?.hint,
  ]
    .filter((p): p is string => typeof p === 'string')
    .join(' ');
  // Do mais específico para o mais genérico: `move_target_not_found` contém
  // `not_found`, e `department_not_found` não pode roubar a frase do destino.
  const chaves = [
    'move_target_already_has_department_conversation',
    'move_target_not_found',
    'invalid_move_target',
    'department_not_found',
    'not_authorized',
    'not_authenticated',
  ];
  for (const chave of chaves) {
    if (texto.includes(chave)) return MENSAGENS[chave];
  }
  return GENERICA;
}

/** Retorno da RPC → resultado da tela. */
export function interpretarRetorno(data: unknown): ResultadoDeExclusao {
  if (data === null || typeof data !== 'object') return { tipo: 'erro', mensagem: GENERICA };
  const r = data as Record<string, unknown>;
  if (r.ok === true) {
    return {
      tipo: 'excluido',
      nome: typeof r.name === 'string' ? r.name : null,
      membrosMovidos: inteiro(r.moved_members),
      conversasMovidas: inteiro(r.moved_conversations),
    };
  }
  if (r.error === 'department_in_use') {
    return {
      tipo: 'em-uso',
      membros: inteiro(r.members),
      conversas: inteiro(r.conversations),
      filas: inteiro(r.queues),
    };
  }
  return { tipo: 'erro', mensagem: typeof r.error === 'string' ? (MENSAGENS[r.error] ?? GENERICA) : GENERICA };
}

export function useExcluirDepartamento() {
  const [excluindo, setExcluindo] = useState(false);

  const excluir = useCallback(
    async (departmentId: string, moverPara?: string | null): Promise<ResultadoDeExclusao> => {
      if (!departmentId) return { tipo: 'erro', mensagem: GENERICA };
      setExcluindo(true);
      try {
        const { data, error } = await supabase.rpc('delete_department', {
          p_department_id: departmentId,
          // Sem destino o argumento NÃO vai na chamada: o default da RPC é NULL e é
          // ele que dispara a contagem de dependentes em vez da exclusão direta.
          ...(moverPara ? { p_move_to: moverPara } : {}),
        });
        if (error) {
          log.error('[ADMIN] falha ao excluir departamento', error);
          return { tipo: 'erro', mensagem: mensagemDaExclusao(error) };
        }
        return interpretarRetorno(data);
      } finally {
        setExcluindo(false);
      }
    },
    [],
  );

  return { excluir, excluindo };
}
