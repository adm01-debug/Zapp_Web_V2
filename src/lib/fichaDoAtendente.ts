import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { criarLeituraConjunta } from '@/lib/leituraConjunta';

type Linha<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

/** O que o app lê do próprio atendente ao abrir: pontuação, conquistas, fixadas e adiadas. */
interface FichaDoAtendente {
  agent_stats?: Linha<'agent_stats'> | null;
  agent_achievements?: Linha<'agent_achievements'>[];
  pinned_conversations?: Pick<Linha<'pinned_conversations'>, 'contact_id'>[];
  conversation_snoozes?: Pick<Linha<'conversation_snoozes'>, 'contact_id' | 'snooze_until'>[];
}

/** Janela olhada pelo aviso de conquista: só o que ainda pode virar festa na tela. */
export const JANELA_CONQUISTAS = 20;

export const daFichaDoAtendente = criarLeituraConjunta<FichaDoAtendente>('ficha-do-atendente', (perfilId) => supabase
  .from('profiles')
  .select('id, agent_stats(*), agent_achievements(*), pinned_conversations!pinned_conversations_pinned_by_fkey(contact_id), conversation_snoozes!conversation_snoozes_snoozed_by_fkey(contact_id, snooze_until)')
  .eq('id', perfilId)
  .order('earned_at', { referencedTable: 'agent_achievements', ascending: false })
  .limit(JANELA_CONQUISTAS, { referencedTable: 'agent_achievements' })
  .gt('conversation_snoozes.snooze_until', new Date().toISOString())
  .maybeSingle(), true).parte;
