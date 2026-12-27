/**
 * Adaptador da tabela `tarefas` (RB-002/RB-003, `sql/promo_tarefas_modelo.sql`),
 * a fonte que qualquer sistema fora do Zapp registra para ligar o módulo ao
 * próprio banco. Mesma regra do adaptador de referência
 * (`supabaseConversationTasks.ts`): é o ÚNICO arquivo do pacote que conhece
 * PostgREST/Realtime para esta tabela.
 *
 * Diferença central para `conversation_tasks`: quem pode VER uma tarefa aqui
 * não é só quem criou. A RLS (`tarefas_pode('ler', ...)`, sql:65-102) já
 * devolve nível P (responsável OU criador), o chefe imediato do responsável e
 * a fila sem dono do próprio departamento — por isso `listar`/`listarParaBadge`
 * não filtram por usuário no cliente: filtrar aqui escondia o que a RLS mostra
 * (a tarefa de uma regra aparece pro responsável e pro chefe, não só pra quem
 * a "criou", que nem existe quando `criado_por_id` é nulo).
 *
 * Vocabulário do banco (português) ↔ vocabulário do módulo (inglês, herdado
 * do Zapp): mapeado nas duas pontas deste arquivo, só.
 */
import { fetchAllRows, type PageResult } from '../lib/fetchAllRows';
import { secureRandomFloat } from '../lib/secureRandom';
import type {
  FonteDeTarefas,
  LinhaBadge,
  LinhaTarefa,
  NovaTarefa,
  PatchTarefa,
  PosicaoTarefa,
} from '../adapter';
import type { ClienteSupabase } from './supabaseConversationTasks';
import type { ColunaConfig, ConfigQuadros, QuadroConfig } from '../hooks/tasks/colunasPorTime';
import { criarPainelTarefas } from './supabaseTarefasPainel';

const TABELA = 'tarefas';
const COLUNAS =
  'id,titulo,descricao,status,prioridade,prazo,lembrar_em,avisado_em,motivo_espera,' +
  'posicao,iniciada_em,status_mudou_em,concluida_em,criado_por_id,responsavel_id,' +
  'created_at,updated_at,quadro_id,coluna_id,time_id,sla_horas_uteis,campos_travados,coluna_retida_id,' +
  'motivo_cancelamento,resultado';
const COLUNAS_QUADRO = 'id,sistema,time_id,nome,ativo,tipo,cargo_id,departamento_id,slug,posicao,limite_por_pessoa';
const COLUNAS_COLUNA = 'id,quadro_id,nome,status,posicao,limite_cartoes,ativo';

/** Linha como a tabela `tarefas` devolve (nomes do banco, em português). */
interface LinhaBanco {
  id: string;
  titulo: string;
  descricao: string | null;
  status: string;
  prioridade: string;
  prazo: string | null;
  lembrar_em: string | null;
  avisado_em: string | null;
  motivo_espera: string | null;
  posicao: number;
  iniciada_em: string | null;
  status_mudou_em: string;
  concluida_em: string | null;
  criado_por_id: string | null;
  responsavel_id: string | null;
  created_at: string;
  updated_at: string;
  quadro_id: string | null;
  coluna_id: string | null;
  time_id: string | null;
  sla_horas_uteis: number | null;
  campos_travados: string[] | null;
  coluna_retida_id?: string | null;
  motivo_cancelamento?: string | null;
  resultado?: string | null;
}

/** `tarefas` (banco) → `LinhaTarefa` (vocabulário do módulo). */
export function linhaDoBanco(linha: LinhaBanco): LinhaTarefa {
  return {
    id: linha.id,
    title: linha.titulo,
    description: linha.descricao,
    status: linha.status,
    priority: linha.prioridade,
    due_date: linha.prazo,
    remind_at: linha.lembrar_em,
    notified_at: linha.avisado_em,
    waiting_reason: linha.motivo_espera,
    position: linha.posicao,
    started_at: linha.iniciada_em,
    status_changed_at: linha.status_mudou_em,
    completed_at: linha.concluida_em,
    contact_id: null, // `tarefas` não tem contato: é um conceito só do chat do Zapp.
    // Tarefa de regra sem criador (`criado_por_id is null`, sql:362): '' é o
    // mesmo sentinela de "sem dono" que `useUsuarioId()` usa sem login — nunca
    // um id inventado. Quem lê este campo quando vazio já trata (grupo "sem
    // responsável" em `quadroAvancado.ts`, rótulo em `TarefasExemplo.tsx`).
    created_by: linha.criado_por_id ?? '',
    assigned_to: linha.responsavel_id,
    created_at: linha.created_at,
    updated_at: linha.updated_at,
    quadro_id: linha.quadro_id,
    coluna_id: linha.coluna_id,
    time_id: linha.time_id,
    sla_horas_uteis: linha.sla_horas_uteis,
    campos_travados: linha.campos_travados ?? [],
    coluna_retida_id: linha.coluna_retida_id ?? null,
    motivo_cancelamento: linha.motivo_cancelamento ?? null,
    resultado: linha.resultado ?? null,
  };
}

/** `PatchTarefa` (vocabulário do módulo) → colunas de `tarefas` (banco). */
export function patchParaBanco(patch: PatchTarefa): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.title !== undefined) out.titulo = patch.title;
  if (patch.description !== undefined) out.descricao = patch.description;
  if (patch.priority !== undefined) out.prioridade = patch.priority;
  if (patch.due_date !== undefined) out.prazo = patch.due_date;
  if (patch.remind_at !== undefined) out.lembrar_em = patch.remind_at;
  if (patch.notified_at !== undefined) out.avisado_em = patch.notified_at;
  if (patch.waiting_reason !== undefined) out.motivo_espera = patch.waiting_reason;
  if (patch.status !== undefined) out.status = patch.status;
  if (patch.completed_at !== undefined) out.concluida_em = patch.completed_at;
  if (patch.started_at !== undefined) out.iniciada_em = patch.started_at;
  if (patch.coluna_id !== undefined) out.coluna_id = patch.coluna_id;
  if (patch.motivo_cancelamento !== undefined) out.motivo_cancelamento = patch.motivo_cancelamento;
  if (patch.resultado !== undefined) out.resultado = patch.resultado;
  // `contact_id` não existe em `tarefas`: nenhum sistema fora do Zapp manda
  // esse campo (só `NewTaskDialog`/`WorkItemSheet`, que o Zapp usa com a fonte
  // de `conversation_tasks`) — ignorado de propósito, sem lançar.
  return out;
}

export interface OpcoesFonteTarefas {
  /** Nome do sistema dono (`tarefas.sistema`), ex.: `'promo-supply-v2'`. */
  sistema: string;
  /** A-06: colegas citáveis com `@nome` no comentário (os nomes vêm do DP, pelo hospedeiro). */
  colegas?: () => Promise<Array<{ id: string; nome: string }>>;
}

export function criarFonteTarefas(supabase: ClienteSupabase, opcoes: OpcoesFonteTarefas): FonteDeTarefas {
  const { sistema } = opcoes;

  return {
    async listar({ includeCancelled, concluidasDesde }) {
      const base = () => {
        let q = supabase
          .from(TABELA)
          .select(COLUNAS)
          .eq('sistema', sistema)
          // B13 (mesma régua de conversation_tasks): done só dos últimos N dias;
          // cancelled tratado abaixo.
          .or(`status.neq.done,concluida_em.is.null,concluida_em.gte.${concluidasDesde}`)
          .order('posicao', { ascending: true })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true });
        if (!includeCancelled) q = q.not('status', 'eq', 'cancelled');
        return q;
      };

      const { rows, incomplete, error } = await fetchAllRows<LinhaBanco>(
        (from, to) => base().range(from, to) as unknown as PromiseLike<PageResult<LinhaBanco>>,
      );
      if (error) throw new Error(error.message);
      if (incomplete) throw new Error('Leitura de tarefas incompleta');
      return rows.map(linhaDoBanco);
    },

    async listarParaBadge() {
      const { rows, incomplete, error } = await fetchAllRows<LinhaBanco>(
        (from, to) => supabase
          .from(TABELA)
          .select('id,prazo,lembrar_em,avisado_em,status')
          .eq('sistema', sistema)
          .not('status', 'in', '("done","cancelled")')
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<LinhaBanco>>,
      );
      if (error) throw new Error(error.message);
      if (incomplete) throw new Error('Leitura de tarefas incompleta (badge)');
      return rows.map((r): LinhaBadge => ({
        id: r.id,
        due_date: r.prazo,
        remind_at: r.lembrar_em,
        notified_at: r.avisado_em,
        status: r.status,
      }));
    },

    async inserir(tarefa: NovaTarefa) {
      const row = {
        sistema,
        titulo: tarefa.title,
        descricao: tarefa.description,
        criado_por_id: tarefa.created_by,
        responsavel_id: tarefa.assigned_to,
        prioridade: tarefa.priority,
        status: tarefa.status,
        posicao: tarefa.position,
        prazo: tarefa.due_date,
        lembrar_em: tarefa.remind_at,
        motivo_espera: tarefa.waiting_reason,
        // A policy `tarefas_criar` só aceita a chave da tela no espaço
        // `tela:<criado_por_id>:` (a de regra é `<regra_id>:<chave>`).
        chave_idempotencia: tarefa.client_task_id ? `tela:${tarefa.created_by}:${tarefa.client_task_id}` : null,
        ...(tarefa.quadro_id ? { quadro_id: tarefa.quadro_id, coluna_id: tarefa.coluna_id ?? null } : {}),
      };
      const { data, error } = await supabase.from(TABELA).insert(row).select('id').single();
      if (error) {
        // 23505 = chave única (sql:400): a tarefa JÁ existe. Idempotente, não é erro.
        if ((error as { code?: string }).code === '23505') return null;
        throw error;
      }
      return (data as { id: string } | null)?.id ?? null;
    },

    async atualizar(id, patch) {
      // O gatilho `tarefas_antes_de_gravar` (sql, trava de prazo 0.15.1) recusa
      // a troca de `prazo` fora de quem criou/chefe com 42501 + hint
      // `prazo_travado`; o erro cru do PostgREST já carrega `.hint`, então
      // repassar sem embrulhar é o que o hook espera (`err.hint`).
      const { error } = await supabase.from(TABELA).update(patchParaBanco(patch)).eq('id', id);
      if (error) throw error;
    },

    async atualizarContando(id, patch) {
      const { data, error } = await supabase
        .from(TABELA)
        .update(patchParaBanco(patch))
        .eq('id', id)
        .select('id');
      if (error) throw error;
      return Array.isArray(data) ? data.length : 0;
    },

    async gravarPosicoes(linhas: PosicaoTarefa[]) {
      // Mesma trava de `supabaseConversationTasks.ts`: `titulo` é NOT NULL sem
      // default, e o upsert só toca linhas que já existem (reordenar não cria).
      const { error } = await supabase
        .from(TABELA)
        .upsert(
          linhas.map((l) => ({
            id: l.id,
            posicao: l.position,
            titulo: l.title,
            criado_por_id: l.created_by,
          })),
          { onConflict: 'id' },
        );
      if (error) throw error;
    },

    async motivosCancelamento(quadroId) {
      // A-04: a RLS mostra a lista padrão a todo colaborador ativo e a do quadro a
      // quem vê o quadro. O quadro com lista própria usa só ela (o banco confere igual).
      let q = supabase
        .from('tarefa_motivos_cancelamento')
        .select('motivo,quadro_id,posicao')
        .eq('ativo', true)
        .limit(1_000);
      q = quadroId ? q.or(`quadro_id.is.null,quadro_id.eq.${quadroId}`) : q.is('quadro_id', null);
      const { data, error } = await q.order('posicao', { ascending: true }).order('motivo', { ascending: true });
      if (error) throw new Error(error.message);
      const linhas = (data ?? []) as Array<{ motivo: string; quadro_id: string | null }>;
      const doQuadro = linhas.filter((l) => quadroId && l.quadro_id === quadroId);
      return (doQuadro.length > 0 ? doQuadro : linhas.filter((l) => l.quadro_id === null)).map((l) => l.motivo);
    },

    async listarCanceladas(desde) {
      const { rows, incomplete, error } = await fetchAllRows<LinhaBanco>(
        (from, to) => supabase
          .from(TABELA)
          .select(COLUNAS)
          .eq('sistema', sistema)
          .eq('status', 'cancelled')
          .gte('concluida_em', desde)
          .order('concluida_em', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<LinhaBanco>>,
      );
      if (error) throw new Error(error.message);
      if (incomplete) throw new Error('Leitura de canceladas incompleta');
      return rows.map(linhaDoBanco);
    },

    painel: criarPainelTarefas(supabase, opcoes.colegas),

    async listarQuadros(): Promise<ConfigQuadros> {
      // A-03: a RLS (`tarefas_pode_ver_quadro`) já devolve só os quadros que a
      // pessoa vê — do time, do cargo e do departamento dela — e as colunas deles.
      const quadros = await fetchAllRows<QuadroConfig>(
        (from, to) => supabase
          .from('tarefa_quadros')
          .select(COLUNAS_QUADRO)
          .eq('sistema', sistema)
          .eq('ativo', true)
          .order('posicao', { ascending: true })
          .order('nome', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<QuadroConfig>>,
      );
      if (quadros.error) throw new Error(quadros.error.message);
      if (quadros.incomplete) throw new Error('Leitura de quadros incompleta');
      const ids = quadros.rows.map((q) => q.id);
      if (ids.length === 0) return { quadros: [], colunas: [] };
      const colunas = await fetchAllRows<ColunaConfig>(
        (from, to) => supabase
          .from('tarefa_colunas')
          .select(COLUNAS_COLUNA)
          .in('quadro_id', ids)
          .eq('ativo', true)
          .order('posicao', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ColunaConfig>>,
      );
      if (colunas.error) throw new Error(colunas.error.message);
      if (colunas.incomplete) throw new Error('Leitura de colunas incompleta');
      return { quadros: quadros.rows, colunas: colunas.rows };
    },

    assinarMudancas(_usuarioId, aoMudar) {
      // Nome único por instância (mesmo motivo de `supabaseConversationTasks.ts`):
      // `channel(topic)` repetido devolve o canal já vivo, e `.on()` depois de
      // `subscribe()` lança.
      const channel = supabase
        .channel(`tarefas:${sistema}:${secureRandomFloat().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: TABELA, filter: `sistema=eq.${sistema}` },
          () => aoMudar(),
        )
        .subscribe();
      return () => { void supabase.removeChannel(channel); };
    },
  };
}
