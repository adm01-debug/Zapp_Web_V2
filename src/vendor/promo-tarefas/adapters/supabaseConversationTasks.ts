/**
 * Adaptador de referência: tabela `conversation_tasks` do Zapp Web V2 (Supabase).
 *
 * É o ÚNICO arquivo do pacote que conhece PostgREST/Realtime. As consultas são
 * as mesmas que o `useMyWorkItems` do Zapp fazia (mesmos filtros, mesma ordem,
 * mesma paginação completa), só que atrás da `FonteDeTarefas`.
 *
 * O cliente entra por parâmetro (o `supabase` do sistema), então este arquivo
 * não importa `@supabase/supabase-js` nem o cliente de nenhum projeto. A tabela
 * `tarefas` da migration-modelo (RB-003) ganha a sua própria fonte.
 */
import { fetchAllRows, type PageResult } from '../lib/fetchAllRows';
import { secureRandomFloat } from '../lib/secureRandom';
import type {
  FonteDeTarefas,
  LinhaBadge,
  LinhaTarefa,
  NotificacoesDoHospedeiro,
} from '../adapter';

/**
 * Forma mínima do cliente supabase-js que o adaptador usa. Estrutural de
 * propósito: o construtor encadeável do PostgREST não tem um tipo estável entre
 * versões, e o pacote não depende de `@supabase/supabase-js`.
 */
export interface ClienteSupabase {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(tabela: string): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  channel(nome: string): any;
  removeChannel(canal: unknown): unknown;
  /** A-06 (opcional): RPC e Storage, que só a fonte da tabela `tarefas` usa. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpc?(funcao: string, args?: Record<string, unknown>): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  storage?: { from(bucket: string): any };
}

const TABELA = 'conversation_tasks';
const COLUNAS_COM_CONTATO =
  '*, contact:contacts!conversation_tasks_contact_id_fkey(id,name,phone,avatar_url,contact_type)';

export function criarFonteConversationTasks(supabase: ClienteSupabase): FonteDeTarefas {
  return {
    async listar({ usuarioId, contactId, includeCancelled, concluidasDesde }) {
      // Construtor da consulta-base: uma vez por pagina (`.range()` muta o
      // builder, entao cada pagina precisa do proprio filtro).
      const base = () => {
        let q = supabase
          .from(TABELA)
          .select(COLUNAS_COM_CONTATO)
          .eq('created_by', usuarioId)   // RLS tambem filtra, mas explicito e mais rapido
          // B13: done so dos ultimos 30 dias; cancelled tratado logo abaixo.
          // `completed_at.is.null` cobre linhas `done` legadas sem carimbo de
          // conclusao (o trigger de estado so grava em UPDATE e o backfill de
          // reminders inseriu `done` direto); sem isso ficariam invisiveis.
          .or(`status.neq.done,completed_at.is.null,completed_at.gte.${concluidasDesde}`)
          .order('position', { ascending: true })
          .order('created_at', { ascending: false })
          // R2-MOD-054 — desempate unico para a paginacao ser estavel.
          .order('id', { ascending: true });

        if (contactId) q = q.eq('contact_id', contactId);
        if (!includeCancelled) q = q.not('status', 'eq', 'cancelled');
        return q;
      };

      // R2-MOD-054 — leitura PAGINADA: um `select` sem `range` devolve so a
      // primeira pagina do PostgREST (teto do projeto: 1000 linhas).
      const { rows, incomplete, error } = await fetchAllRows<LinhaTarefa>(
        (from, to) => base().range(from, to) as unknown as PromiseLike<PageResult<LinhaTarefa>>,
      );
      if (error) throw new Error(error.message);
      // Nunca tratar leitura parcial como lista completa.
      if (incomplete) throw new Error('Leitura de conversation_tasks incompleta');
      return rows;
    },

    async listarParaBadge(usuarioId) {
      const { rows, incomplete, error } = await fetchAllRows<LinhaBadge>(
        (from, to) => supabase
          .from(TABELA)
          .select('id,due_date,remind_at,notified_at,status')
          .eq('created_by', usuarioId)
          .not('status', 'in', '("done","cancelled")')
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<LinhaBadge>>,
      );
      if (error) throw new Error(error.message);
      if (incomplete) throw new Error('Leitura de conversation_tasks incompleta (badge)');
      return rows;
    },

    async inserir(tarefa) {
      const { data, error } = await supabase.from(TABELA).insert(tarefa).select('id').single();
      if (error) {
        // 23505 = violação da chave única (created_by, client_task_id): a tarefa
        // JÁ existe. O pedido é idempotente — não é erro para o usuário.
        if ((error as { code?: string }).code === '23505') return null;
        throw error;
      }
      return (data as { id: string } | null)?.id ?? null;
    },

    async atualizar(id, patch) {
      const { error } = await supabase.from(TABELA).update(patch).eq('id', id);
      if (error) throw error;
    },

    async atualizarContando(id, patch) {
      const { data, error } = await supabase.from(TABELA).update(patch).eq('id', id).select('id');
      if (error) throw error;
      return Array.isArray(data) ? data.length : 0;
    },

    async gravarPosicoes(linhas) {
      const { error } = await supabase.from(TABELA).upsert(linhas, { onConflict: 'id' });
      if (error) throw error;
    },

    assinarMudancas(usuarioId, aoMudar) {
      // Nome UNICO por instancia: `RealtimeClient.channel(topic)` devolve o canal
      // EXISTENTE quando o topico se repete, e `.on()` depois de `subscribe()`
      // lanca. Duas instancias vivas na mesma pagina derrubavam a segunda.
      const channel = supabase
        .channel(`work-items:${usuarioId}:${secureRandomFloat().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: TABELA,
            filter: 'created_by=eq.' + usuarioId,
          },
          () => aoMudar(),
        )
        .subscribe();
      return () => { void supabase.removeChannel(channel); };
    },
  };
}

/** Notificações do Zapp (`public.notifications`): marcar o alarme como lido. */
export function criarNotificacoesSupabase(supabase: ClienteSupabase): NotificacoesDoHospedeiro {
  return {
    async marcarComoLida(notificationId) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', notificationId);
      if (error) throw error;
    },
  };
}
