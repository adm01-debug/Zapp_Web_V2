import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';

const log = getLogger('useTeamPresence');

export interface PresenceUser { userId: string; name: string; onlineAt: string; }

export function useTeamPresence(
  conversationId: string,
  currentUserId: string | null,
  currentUserName?: string,
) {
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!currentUserId) return;
    const channel = supabase.channel(`team-presence-${conversationId}`, {
      config: { private: true, presence: { key: currentUserId } },
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ name: string; onlineAt: string }>();
        const users: PresenceUser[] = Object.entries(state).map(([userId, metas]) => ({
          userId,
          name: metas[0]?.name ?? '',
          onlineAt: metas[0]?.onlineAt ?? '',
        }));
        setOnlineUsers(users);
      })
      .subscribe(async (status) => {
        // F88: canal de presença caía sem rastro; quem estava online congelava na tela.
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          log.warn('team:presence CHANNEL_ERROR', { conversationId, status });
        }
        if (status === 'SUBSCRIBED') {
          await channel.track({ name: currentUserName ?? '', onlineAt: new Date().toISOString() });
        }
      });
    return () => { void supabase.removeChannel(channel); };
  }, [conversationId, currentUserId, currentUserName]);

  return { onlineUsers, onlineCount: onlineUsers.length };
}
