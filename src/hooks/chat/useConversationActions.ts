import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { undoToast } from '@/lib/undoToast';
import { snoozeDurationToDate } from '@/hooks/chat/snoozeDurations';
import {
  archiveConversations,
  isWaitingArchiveError,
  restoreConversationStatuses,
  WAITING_CANNOT_ARCHIVE_MESSAGE,
} from '@/hooks/inbox/conversationArchive';
import { transferConversation, transferErrorMessage } from '@/lib/inbox/transferConversation';
import { queryClient } from '@/lib/queryClient';
import { daFichaDoAtendente } from '@/lib/fichaDoAtendente';
import { obterPerfilDaSessao, obterUsuarioDaSessao } from '@/lib/sessaoDoUsuario';

// Bus de sincronização de favoritos — múltiplas instâncias do hook ficam em sync
const _favBus = new EventTarget();
// Bus de sincronização de adiamentos — a lista (sidebar) e o painel do chat usam
// instâncias separadas do hook; o evento carrega o adiamento em si (contact_id +
// vencimento em epoch ms) em vez de disparar novo SELECT, que sobrescreveria o
// estado otimista com uma leitura defasada.
const _snoozeBus = new EventTarget();

interface SnoozeChange {
  contactId: string;
  until: number;
}

interface FavoriteContact {
  contact_id: string;
}

/**
 * Uma leitura para todas as instâncias do hook (lista, painel, cabeçalho e detalhes): cada
 * uma consultava por conta própria e abrir UMA conversa custava ~40 pedidos. Quem grava
 * atualiza o valor guardado, então a releitura do `_favBus` já encontra a resposta nova.
 */
const VALIDADE_MS = 5 * 60 * 1000;
const chaveFixadas = (perfilId: string) => ['conversation-actions', 'pinned', perfilId] as const;
const chaveFavoritos = (userId: string) => ['conversation-actions', 'favorites', userId] as const;
const chaveAdiadas = (perfilId: string) => ['conversation-actions', 'snoozes', perfilId] as const;

async function lerGuardado<T>(queryKey: readonly unknown[], ler: () => PromiseLike<{ data: T | null; error?: unknown }>): Promise<T | null> {
  return queryClient.fetchQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await ler();
      if (error || !data) throw error ?? new Error('leitura sem dados');
      return data;
    },
    staleTime: VALIDADE_MS,
    retry: false,
  }).catch(() => null);
}

/**
 * Depois de gravar: descarta a leitura em voo (anterior à gravação) e ajusta o valor guardado.
 * Sem valor guardado não há o que ajustar: quem reler em seguida vai ao banco.
 */
async function ajustarGuardado<T>(queryKey: readonly unknown[], mudar: (atual: T[]) => T[]): Promise<void> {
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<T[]>(queryKey, (atual) => (atual ? mudar(atual) : undefined));
}

/**
 * As RPCs de conversa levantam erros com código (`already_assigned`,
 * `not_authorized`, ...) porque o chamador original era o app V3. Numa tela, o
 * atendente precisa da frase — sem isso ele lê "P0001".
 */
const ASSUME_ERRORS: Record<string, string> = {
  already_assigned: 'Outro atendente já assumiu esta conversa. Atualize a lista.',
  not_authorized: 'Você não faz parte da fila desta conversa.',
  conversation_not_active: 'Conversa arquivada não pode ser assumida.',
  concurrent_assignment: 'Outro atendente assumiu no mesmo instante. Atualize a lista.',
  contact_not_found: 'Conversa não encontrada.',
  profile_not_found: 'Seu usuário não tem perfil de atendente.',
  not_authenticated: 'Sessão expirada. Entre novamente.',
};

function assumeErrorMessage(message: string | undefined): string {
  const codigo = (message ?? '').trim();
  return ASSUME_ERRORS[codigo] ?? 'Não foi possível assumir a conversa. Tente novamente.';
}

export function useConversationActions() {
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  // Adiamentos ativos por contato: contact_id → vencimento (epoch ms). Guardar o
  // vencimento (e não só o id) é o que permite retomar a conversa na hora devida.
  const [snoozes, setSnoozes] = useState<Map<string, number>>(new Map());
  // Marca temporal que avança no vencimento do próximo adiamento, forçando o
  // recálculo de `snoozedIds` — sem isso, `isSnoozed` ficaria "verdadeiro" para
  // sempre e a conversa nunca voltaria à lista.
  const [agora, setAgora] = useState(() => Date.now());
  const [profileId, setProfileId] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const loadProfile = useCallback(async () => {
    const perfil = await obterPerfilDaSessao();
    if (perfil && mountedRef.current) setProfileId(perfil.id);
  }, []);

  const loadPinned = useCallback(async (pid: string) => {
    const data = await lerGuardado(chaveFixadas(pid), async () => {
      const ficha = await daFichaDoAtendente(pid, ['pinned_conversations'], chaveFixadas(pid), (f) => f.pinned_conversations);
      return ficha ? { data: ficha.valor } : supabase.from('pinned_conversations').select('contact_id').eq('pinned_by', pid);
    });
    if (data && mountedRef.current) setPinnedIds(new Set(data.map((p) => p.contact_id)));
  }, []);

  const loadFavorites = useCallback(async () => {
    const { data: { user } } = await obterUsuarioDaSessao();
    if (!user || !mountedRef.current) return;
    const data = await lerGuardado(chaveFavoritos(user.id), () => supabase
      .from('favorite_contacts')
      .select('contact_id')
      .eq('user_id', user.id));
    if (data && mountedRef.current) setFavoriteIds(new Set(data.map((f: FavoriteContact) => f.contact_id)));
  }, []);

  const loadSnoozed = useCallback(async (pid: string) => {
    const data = await lerGuardado(chaveAdiadas(pid), async () => {
      const ficha = await daFichaDoAtendente(pid, ['conversation_snoozes'], chaveAdiadas(pid), (f) => f.conversation_snoozes);
      return ficha ? { data: ficha.valor } : supabase
        .from('conversation_snoozes')
        .select('contact_id, snooze_until')
        .eq('snoozed_by', pid)
        .gt('snooze_until', new Date().toISOString());
    });
    if (data && mountedRef.current) {
      setSnoozes(new Map(data.map((s) => [s.contact_id, new Date(s.snooze_until).getTime()])));
      setAgora(Date.now());
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadFavorites();
    // Sincronizar com outras instâncias do hook (VRL ↔ ContactHeaderSection)
    const onFavChange = () => { if (mountedRef.current) loadFavorites(); };
    _favBus.addEventListener('change', onFavChange);
    return () => { _favBus.removeEventListener('change', onFavChange); };
  }, [loadProfile, loadFavorites]);

  useEffect(() => {
    if (profileId) {
      loadPinned(profileId);
      loadSnoozed(profileId);
    }
  }, [profileId, loadPinned, loadSnoozed]);

  // Sincroniza adiamentos entre instâncias (lista ↔ painel do chat): o evento já
  // traz o vencimento, então aplicamos localmente sem refazer o SELECT.
  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<SnoozeChange>).detail;
      if (!detail || !mountedRef.current) return;
      setSnoozes((prev) => {
        const next = new Map(prev);
        next.set(detail.contactId, detail.until);
        return next;
      });
      setAgora(Date.now());
    };
    _snoozeBus.addEventListener('change', onChange);
    return () => { _snoozeBus.removeEventListener('change', onChange); };
  }, []);

  // Retomada: agenda um tick para o vencimento mais próximo; ao disparar, `agora`
  // avança e o adiamento vencido deixa de contar, fazendo a conversa voltar sozinha.
  useEffect(() => {
    const futuros = [...snoozes.values()].filter((until) => until > agora);
    if (futuros.length === 0) return;
    const proximo = Math.min(...futuros);
    const id = window.setTimeout(() => setAgora(Date.now()), Math.max(0, proximo - agora) + 1);
    return () => { window.clearTimeout(id); };
  }, [snoozes, agora]);

  const pinConversation = useCallback(async (contactId: string) => {
    if (!profileId) {
      toast.error('Não foi possível fixar a conversa: perfil não carregado');
      return;
    }
    const { error } = await supabase
      .from('pinned_conversations')
      .insert({ contact_id: contactId, pinned_by: profileId, position: 0 });
    if (error) {
      toast.error('Erro ao fixar conversa');
      return;
    }
    await ajustarGuardado<FavoriteContact>(chaveFixadas(profileId), (atual) => [...atual, { contact_id: contactId }]);
    setPinnedIds(prev => new Set([...prev, contactId]));
    void loadPinned(profileId);
    toast.success('Conversa fixada');
  }, [profileId, loadPinned]);

  const unpinConversation = useCallback(async (contactId: string) => {
    if (!profileId) {
      toast.error('Não foi possível desafixar a conversa: perfil não carregado');
      return;
    }
    const { error } = await supabase
      .from('pinned_conversations')
      .delete()
      .eq('contact_id', contactId)
      .eq('pinned_by', profileId);
    if (error) {
      toast.error('Erro ao desafixar conversa');
      return;
    }
    await ajustarGuardado<FavoriteContact>(chaveFixadas(profileId), (atual) => atual.filter((p) => p.contact_id !== contactId));
    setPinnedIds(prev => { const n = new Set(prev); n.delete(contactId); return n; });
    void loadPinned(profileId);
    toast.success('Conversa desafixada');
  }, [profileId, loadPinned]);

  const favoriteContact = useCallback(async (contactId: string) => {
    const { data: { user } } = await obterUsuarioDaSessao();
    if (!user) {
      toast.error('Não foi possível favoritar: sessão não carregada');
      return;
    }
    const { error } = await supabase
      .from('favorite_contacts')
      .insert({ contact_id: contactId, user_id: user.id });
    if (error) {
      toast.error('Erro ao favoritar contato');
      return;
    }
    await ajustarGuardado<FavoriteContact>(chaveFavoritos(user.id), (atual) => [...atual, { contact_id: contactId }]);
    setFavoriteIds(prev => new Set([...prev, contactId]));
    _favBus.dispatchEvent(new CustomEvent('change'));
    toast.success('Contato favoritado');
  }, []);

  const unfavoriteContact = useCallback(async (contactId: string) => {
    const { data: { user } } = await obterUsuarioDaSessao();
    if (!user) {
      toast.error('Não foi possível remover o favorito: sessão não carregada');
      return;
    }
    const { error } = await supabase
      .from('favorite_contacts')
      .delete()
      .eq('contact_id', contactId)
      .eq('user_id', user.id);
    if (error) {
      toast.error('Erro ao remover favorito');
      return;
    }
    await ajustarGuardado<FavoriteContact>(chaveFavoritos(user.id), (atual) => atual.filter((f) => f.contact_id !== contactId));
    setFavoriteIds(prev => { const n = new Set(prev); n.delete(contactId); return n; });
    _favBus.dispatchEvent(new CustomEvent('change'));
    toast.success('Favorito removido');
  }, []);

  const snoozeConversation = useCallback(async (contactId: string, duration: string) => {
    if (!profileId) return;
    // A regra de "próxima semana" (e de amanhã às 9h) mora em snoozeDurations,
    // compartilhada com quem mais adia — uma versão só do cálculo.
    const snoozeUntil = snoozeDurationToDate(duration);

    // Gravação que PRESERVA o adiamento anterior em caso de falha: a nova linha
    // é inserida ANTES de a antiga ser removida. Antes o delete vinha primeiro e
    // uma inserção recusada (RLS/rede) apagava o adiamento que já existia — a
    // conversa sumia do adiamento por causa de uma gravação que falhou.
    const { data: anteriores, error: selectError } = await supabase
      .from('conversation_snoozes')
      .select('id')
      .eq('contact_id', contactId)
      .eq('snoozed_by', profileId);
    if (selectError) {
      toast.error('Erro ao adiar conversa. Tente novamente.');
      return;
    }
    // Sem índice único, o par (contact_id, snoozed_by) pode ter várias linhas:
    // é preciso remover TODAS, como o delete original fazia.
    const idsAnteriores = (anteriores ?? []).map((linha) => linha.id);

    // O `.select('id')` devolve o id da linha nova para a reversão explícita
    // abaixo (se a remoção das antigas falhar, a nova é apagada de volta).
    const { data: inserido, error } = await supabase
      .from('conversation_snoozes')
      .insert({
        contact_id: contactId,
        snoozed_by: profileId,
        snooze_until: snoozeUntil.toISOString(),
      })
      .select('id')
      .single();
    if (error) {
      // Falha visível e adiamento anterior intacto (as linhas antigas só são
      // removidas abaixo, depois do aceite).
      toast.error('Erro ao adiar conversa. Tente novamente.');
      return;
    }

    if (idsAnteriores.length > 0) {
      const { error: deleteError } = await supabase
        .from('conversation_snoozes')
        .delete()
        .in('id', idsAnteriores);
      if (deleteError) {
        // Sem a remoção, sobrariam duas linhas e a antiga (com vencimento
        // mais tarde) poderia manter a conversa adiada além do novo prazo:
        // reverte a linha nova em vez de sinalizar sucesso inconsistente.
        if (inserido?.id) {
          await supabase.from('conversation_snoozes').delete().eq('id', inserido.id);
        }
        toast.error('Erro ao adiar conversa. Tente novamente.');
        return;
      }
    }

    await ajustarGuardado<{ contact_id: string; snooze_until: string }>(chaveAdiadas(profileId), (atual) => [
      ...atual.filter((s) => s.contact_id !== contactId),
      { contact_id: contactId, snooze_until: snoozeUntil.toISOString() },
    ]);
    const until = snoozeUntil.getTime();
    setSnoozes((prev) => {
      const next = new Map(prev);
      next.set(contactId, until);
      return next;
    });
    setAgora(Date.now());
    _snoozeBus.dispatchEvent(new CustomEvent<SnoozeChange>('change', { detail: { contactId, until } }));
    toast.success('Conversa adiada');
  }, [profileId]);

  // Arquivar é mudar o ESTADO da conversa, não tirar o responsável: grava
  // conversation_status (lido pelo chip "Arquivadas") pela mesma semântica do
  // /archive e do lote. O Desfazer devolve o status ANTERIOR: conversa
  // encerrada volta a 'resolved' pelo modo restore da RPC (sem novo
  // encerramento) em vez de ser reaberta como 'open'.
  const archiveContact = useCallback(async (contactId: string) => {
    let anteriores: Awaited<ReturnType<typeof archiveConversations>>;
    try {
      anteriores = await archiveConversations([contactId]);
    } catch (error) {
      toast.error(isWaitingArchiveError(error) ? WAITING_CANNOT_ARCHIVE_MESSAGE : 'Erro ao arquivar conversa');
      return;
    }
    undoToast({
      message: 'Conversa arquivada',
      icon: '📦',
      onUndo: async () => {
        // undoToast já avisa e reoferece em erro.
        await restoreConversationStatuses(anteriores);
      },
    });
  }, []);

  /**
   * Reabre conversa RESOLVIDA/ARQUIVADA pela RPC `reopen_conversation`
   * (migration 20261013210003) — a MESMA que o gatilho usa quando o contato
   * escreve, então o estado e o evento ficam iguais pelos dois caminhos.
   * Devolve o estado novo para quem chamou levar a lista ao chip certo (a
   * conversa sai de Resolvidas/Arquivadas) e `null` quando falhou.
   */
  const reopenConversation = useCallback(async (
    contactId: string,
  ): Promise<{ status: string | null; reopened: boolean } | null> => {
    const { data, error } = await supabase.rpc('reopen_conversation', { p_contact_id: contactId });
    const linha = Array.isArray(data) ? data[0] : data;
    if (error || !linha) {
      toast.error('Erro ao reabrir conversa. Tente novamente.');
      return null;
    }
    // `reopened=false`: o contato já estava ativo (outra pessoa reabriu antes) e
    // nenhum evento foi gravado — avisa em vez de dar sucesso por algo que não mudou.
    if (linha.reopened === false) {
      toast.info('A conversa já está ativa');
    } else {
      toast.success('Conversa reaberta');
    }
    return { status: linha.conversation_status ?? null, reopened: linha.reopened === true };
  }, []);

  const transferContact = useCallback(async (
    contactId: string,
    type: 'agent' | 'queue' | 'connection',
    targetId: string,
    note?: string,
    expectedAgentId?: string | null,
  ) => {
    if (type === 'connection') {
      toast.error('Transferência por conexão ainda não é suportada');
      return;
    }

    const trimmedNote = note?.trim();
    const { error } = await transferConversation({
      contactId,
      toAgentId: type === 'agent' ? targetId : undefined,
      toQueueId: type === 'queue' ? targetId : undefined,
      note: trimmedNote || undefined,
      // Compare-and-set do dono visto na lista (null = sem dono; 40001 se mudou).
      expectedAgentId,
    });

    // Rejeita (não só toast): quem chamou precisa saber que falhou — a sidebar
    // usa a rejeição pra manter o diálogo/alvo abertos. A RPC é transacional:
    // erro nela significa que nem UPDATE em contacts nem evento foram persistidos.
    if (error) {
      toast.error(transferErrorMessage(error, 'Erro ao transferir conversa'));
      throw error;
    }
    toast.success(type === 'agent' ? 'Chat transferido para outro atendente' : 'Chat transferido para outra fila');
  }, []);

  // Só conta como adiada a conversa cujo prazo ainda não venceu — ao passar o
  // vencimento (tick acima), some do conjunto e a conversa volta à lista.
  /**
   * "Assumir": coloca o usuário logado como responsável pela conversa.
   *
   * A RPC `assume_conversation` já existia desde outubro (autorização por fila,
   * auditoria em audit_logs, compare-and-set) mas NENHUMA tela a chamava — o
   * único jeito de pegar uma conversa era transferi-la para si. Ela também
   * registra a posse (IA-108), então o bot para de responder.
   */
  const assumeConversation = useCallback(async (contactId: string) => {
    const { error } = await supabase.rpc('assume_conversation', { p_contact_id: contactId });
    if (error) {
      toast.error(assumeErrorMessage(error.message));
      throw error;
    }
    toast.success('Conversa assumida');
  }, []);

  /**
   * "Devolver à fila": tira o responsável e devolve o contato para `waiting`.
   * Também libera a posse (IA-108) — o bot volta a poder responder.
   */
  const returnToQueue = useCallback(async (contactId: string, reason?: string) => {
    const { error } = await supabase.rpc('return_conversation_to_queue', {
      p_contact_id: contactId,
      ...(reason ? { p_reason: reason } : {}),
    });
    if (error) {
      toast.error('Não foi possível devolver a conversa à fila. Tente novamente.');
      throw error;
    }
    toast.success('Conversa devolvida à fila');
  }, []);

  const snoozedIds = useMemo(
    () => new Set([...snoozes.entries()].filter(([, until]) => until > agora).map(([id]) => id)),
    [snoozes, agora],
  );

  const isPinned = useCallback((contactId: string) => pinnedIds.has(contactId), [pinnedIds]);
  const isFavorite = useCallback((contactId: string) => favoriteIds.has(contactId), [favoriteIds]);
  const isSnoozed = useCallback((contactId: string) => snoozedIds.has(contactId), [snoozedIds]);

  return {
    pinnedIds,
    favoriteIds,
    snoozedIds,
    isPinned,
    isFavorite,
    isSnoozed,
    pinConversation,
    unpinConversation,
    favoriteContact,
    unfavoriteContact,
    snoozeConversation,
    archiveContact,
    reopenConversation,
    transferContact,
    assumeConversation,
    returnToQueue,
    profileId,
  };
}
