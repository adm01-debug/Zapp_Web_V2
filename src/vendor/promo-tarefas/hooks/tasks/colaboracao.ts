/**
 * Delegar, comentários e anexos (RB-002, peça 5).
 *
 * Delegar segue o que o Champions faz ao atribuir (`assigned_to` + quem atribuiu,
 * `assign_task_to_squad`), com as travas do modelo SQL do promo-tarefas
 * (`campos_travados`, tarefa fechada não muda de dono). Comentário e anexo
 * seguem as tabelas `tarefa_comentarios` e `tarefa_anexos`: texto não vazio,
 * menções como lista de colaboradores, anexo por caminho do Storage + hash.
 * Só valida e monta o que gravar; quem grava é a fonte do sistema.
 */
import type { WorkItemEquipe } from './workItemExtra.types';

// ---------------------------------------------------------------------------
// Delegar
// ---------------------------------------------------------------------------

export type RecusaDelegacao = 'sem_destino' | 'mesmo_responsavel' | 'tarefa_fechada' | 'campo_travado';

export interface Delegacao {
  patch: Pick<WorkItemEquipe, 'assigned_to'>;
  /** Linha para `tarefa_eventos` (tipo `tarefa.delegada`). */
  evento: { tipo: 'tarefa.delegada'; dados: { de: string; para: string; por: string; motivo: string | null } };
}

export function delegar(
  tarefa: Pick<WorkItemEquipe, 'assigned_to' | 'status' | 'campos_travados'>,
  paraId: string,
  porId: string,
  motivo?: string,
): { ok: true; delegacao: Delegacao } | { ok: false; reason: RecusaDelegacao } {
  if (!paraId.trim()) return { ok: false, reason: 'sem_destino' };
  if (paraId === tarefa.assigned_to) return { ok: false, reason: 'mesmo_responsavel' };
  if (tarefa.status === 'done' || tarefa.status === 'cancelled') return { ok: false, reason: 'tarefa_fechada' };
  if (tarefa.campos_travados?.some((c) => c === 'assigned_to' || c === 'responsavel_id')) return { ok: false, reason: 'campo_travado' };
  return {
    ok: true,
    delegacao: {
      patch: { assigned_to: paraId },
      evento: { tipo: 'tarefa.delegada', dados: { de: tarefa.assigned_to, para: paraId, por: porId, motivo: motivo?.trim() || null } },
    },
  };
}

// ---------------------------------------------------------------------------
// Comentários
// ---------------------------------------------------------------------------

export const MAX_COMENTARIO = 4000;

export interface Colega { id: string; nome: string }

export interface NovoComentario {
  tarefa_id: string;
  autor_id: string;
  texto: string;
  /** `tarefa_comentarios.mencoes`: colaboradores citados com `@nome`. */
  mencoes: string[];
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');

/** Colegas citados como `@Nome Completo` (sem acento nem maiúscula; o nome mais longo vence). */
export function extrairMencoes(texto: string, colegas: readonly Colega[]): string[] {
  const alvo = semAcento(texto);
  const achados = new Set<string>();
  for (const c of [...colegas].sort((a, b) => b.nome.length - a.nome.length)) {
    const nome = semAcento(c.nome).trim();
    if (nome && alvo.includes(`@${nome}`)) achados.add(c.id);
  }
  return [...achados];
}

export function novoComentario(
  tarefaId: string,
  autorId: string,
  texto: string,
  colegas: readonly Colega[] = [],
): { ok: true; comentario: NovoComentario } | { ok: false; reason: 'vazio' | 'longo' } {
  const limpo = texto.trim();
  if (limpo === '') return { ok: false, reason: 'vazio' };
  if (limpo.length > MAX_COMENTARIO) return { ok: false, reason: 'longo' };
  return { ok: true, comentario: { tarefa_id: tarefaId, autor_id: autorId, texto: limpo, mencoes: extrairMencoes(limpo, colegas) } };
}

// ---------------------------------------------------------------------------
// Anexos
// ---------------------------------------------------------------------------

export const MAX_ANEXO_BYTES = 25 * 1024 * 1024;

export interface NovoAnexo {
  caminho: string;
  tipo?: string | null;
  hash_sha256?: string | null;
  tamanhoBytes: number;
}

export type RecusaAnexo = 'sem_caminho' | 'caminho_invalido' | 'grande_demais' | 'vazio' | 'hash_invalido';

/** Caminho do Storage do sistema dono: relativo, sem `..`. Hash, quando vem, é SHA-256 em hex. */
export function validarAnexo(a: NovoAnexo): { ok: true } | { ok: false; reason: RecusaAnexo } {
  const caminho = a.caminho.trim();
  if (caminho === '') return { ok: false, reason: 'sem_caminho' };
  if (caminho.startsWith('/') || caminho.includes('\\') || caminho.split('/').includes('..')) return { ok: false, reason: 'caminho_invalido' };
  if (!(a.tamanhoBytes > 0)) return { ok: false, reason: 'vazio' };
  if (a.tamanhoBytes > MAX_ANEXO_BYTES) return { ok: false, reason: 'grande_demais' };
  if (a.hash_sha256 && !/^[0-9a-f]{64}$/i.test(a.hash_sha256)) return { ok: false, reason: 'hash_invalido' };
  return { ok: true };
}
