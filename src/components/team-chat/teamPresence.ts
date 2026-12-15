import type { PresenceStatus } from '@/hooks/crm/useAgentPresence';

/**
 * Presença real (tabela `agent_presence`, chave = auth user id), não a conta ativa:
 * a RPC `get_team_profiles` só devolve perfis ativos, então `is_active` marcava
 * todo colega como "Online". Sem linha de presença = offline.
 */
export function presenceOf(map: Record<string, PresenceStatus>, userId: string | null): PresenceStatus {
  return (userId && map[userId]) || 'offline';
}

export const PRESENCE_UI: Record<PresenceStatus, { label: string; dot: string | null; badge: string }> = {
  online: { label: 'Online', dot: 'bg-success', badge: 'bg-success/10 text-success border-success/20' },
  away: { label: 'Ausente', dot: 'bg-status-away', badge: 'bg-status-away/10 text-status-away border-status-away/20' },
  offline: { label: 'Offline', dot: null, badge: '' },
};
