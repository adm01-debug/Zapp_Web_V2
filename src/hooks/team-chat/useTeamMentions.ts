import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { getLogger } from '@/lib/logger';
import { queryKeys } from './queryKeys';

const log = getLogger('useTeamMentions');

/**
 * TC-79 — quem foi mencionado passa a ter ONDE ver as menções.
 *
 * `public.team_message_mentions` é escrita por `notify_team_mentions` a cada mensagem com
 * `metadata.mentioned_profile_ids` e NENHUMA tela a lia: o aviso chegava uma vez pelo sino e,
 * depois disso, não havia lista nenhuma de "me mencionaram aqui". A tabela só tem `SELECT` para
 * `authenticated` (a escrita é do SECURITY DEFINER), e a policy devolve a menção para o membro da
 * conversa, para o mencionado e para admin/supervisor — por isso o filtro por `mentioned_profile_id`
 * aqui é o que faz a lista ser "as MINHAS menções", não um mural das menções dos outros.
 */

/** Teto da lista: menção é aviso recente, não histórico infinito. */
const LIMITE = 50;

export interface TeamMention {
  id: string;
  messageId: string;
  conversationId: string;
  /** Quando a menção foi registrada (a mensagem pode ter sido editada depois). */
  createdAt: string;
  conversationName: string;
  conversationType: string;
  senderName: string;
  /** Trecho da mensagem; vazio quando a mensagem é só mídia. */
  trecho: string;
}

interface RespostaCrua { data: Record<string, unknown>[] | null; error: { message: string; code?: string } | null }
interface ConsultaCrua extends PromiseLike<RespostaCrua> {
  select(colunas: string): ConsultaCrua;
  eq(coluna: string, valor: unknown): ConsultaCrua;
  order(coluna: string, opcoes?: { ascending?: boolean }): ConsultaCrua;
  limit(quantidade: number): ConsultaCrua;
}
/** Uma porta só para `team_message_mentions`, ainda ausente do tipo gerado. */
const bancoDasMencoes = supabase as unknown as { from(tabela: string): ConsultaCrua };

const SELECAO = [
  'id',
  'message_id',
  'conversation_id',
  'created_at',
  'mensagem:team_messages!inner(content, sender:profiles!team_messages_sender_id_fkey(name))',
  'conversa:team_conversations!inner(name, type)',
].join(', ');

/** Embed do PostgREST chega como objeto (um-para-um) ou array; os dois viram o primeiro item. */
function primeiro(valor: unknown): Record<string, unknown> | null {
  if (Array.isArray(valor)) return (valor[0] as Record<string, unknown>) ?? null;
  if (valor && typeof valor === 'object') return valor as Record<string, unknown>;
  return null;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

export function mapMentionRows(rows: Record<string, unknown>[] | null): TeamMention[] {
  const mencoes: TeamMention[] = [];
  for (const row of rows ?? []) {
    const id = texto(row.id);
    const conversationId = texto(row.conversation_id);
    if (!id || !conversationId) continue;
    const mensagem = primeiro(row.mensagem);
    const conversa = primeiro(row.conversa);
    const remetente = primeiro(mensagem?.sender);
    mencoes.push({
      id,
      messageId: texto(row.message_id),
      conversationId,
      createdAt: texto(row.created_at),
      conversationName: texto(conversa?.name) || 'Conversa',
      conversationType: texto(conversa?.type) || 'direct',
      senderName: texto(remetente?.name) || 'Alguém',
      trecho: texto(mensagem?.content).trim(),
    });
  }
  return mencoes;
}

/**
 * Menções ao usuário logado, da mais recente para a mais antiga.
 *
 * `habilitado` evita a consulta enquanto o painel está fechado: menção não precisa ser lida a
 * cada render da lista de conversas.
 */
export function useTeamMentions(habilitado = true) {
  const { profile } = useAuth();
  const profileId = profile?.id ?? null;

  return useQuery<TeamMention[]>({
    queryKey: queryKeys.mentions(profileId),
    enabled: habilitado && !!profileId,
    queryFn: async () => {
      const { data, error } = await bancoDasMencoes
        .from('team_message_mentions')
        .select(SELECAO)
        .eq('mentioned_profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(LIMITE);
      if (error) {
        log.error('Falha ao ler menções do Team Chat', error);
        throw new Error(error.message);
      }
      return mapMentionRows(data);
    },
    staleTime: 30_000,
  });
}
