import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withoutTestFixtureConnections } from '@/lib/whatsapp/sendConnection';

/**
 * F60 — conexões que o operador pode escolher como "Conexão de envio" no
 * compositor do Multiplix.
 *
 * - Só conexões `connected` (o worker `multiplix-send` só usa conectada) e nunca
 *   a fixture do E2E (`withoutTestFixtureConnections`).
 * - Admin/supervisor vê todas. Para os demais vale a MESMA regra de departamento
 *   do envio 1:1 (`enqueue_outbound_message`): conexão sem fila vinculada é livre;
 *   conexão com fila só aparece para quem é membro ativo de uma dessas filas.
 * - `capabilities` vem junto: o compositor avisa quando o texto passa do
 *   `max_chars` declarado (o worker recusa o item nesse caso).
 */
export interface MultiplixSendConnection {
  id: string;
  name: string;
  /**
   * E37: `whatsapp_connections.instance_id` — o identificador que a Evolution e
   * `departments.whatsapp_instance_id` usam. O `id` e a chave da linha, nao serve
   * para ligar o departamento ao numero.
   */
  instance_id: string | null;
  capabilities: Record<string, unknown>;
}

function asCapabilities(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function fetchMultiplixSendConnections(): Promise<MultiplixSendConnection[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return [];

  const { data: rows, error } = await supabase
    .from('whatsapp_connections')
    .select('id, name, instance_id, capabilities')
    .eq('status', 'connected')
    .order('name', { ascending: true });
  if (error) throw error;
  const connections = withoutTestFixtureConnections(rows ?? []);
  if (connections.length === 0) return [];

  const toOption = (c: (typeof connections)[number]): MultiplixSendConnection => ({
    id: c.id,
    name: c.name,
    instance_id: c.instance_id ?? null,
    capabilities: asCapabilities(c.capabilities),
  });

  const { data: isStaff, error: staffError } = await supabase.rpc('is_admin_or_supervisor', { _user_id: user.id });
  if (staffError) throw staffError;
  if (isStaff === true) return connections.map(toOption);

  const { data: links, error: linksError } = await supabase
    .from('whatsapp_connection_queues')
    .select('whatsapp_connection_id, queue_id')
    .in('whatsapp_connection_id', connections.map((c) => c.id));
  if (linksError) throw linksError;

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const myQueues = new Set<string>();
  if (profile?.id) {
    const { data: members, error: membersError } = await supabase
      .from('queue_members')
      .select('queue_id, is_active')
      .eq('profile_id', profile.id);
    if (membersError) throw membersError;
    for (const m of members ?? []) if (m.is_active !== false) myQueues.add(m.queue_id);
  }

  const queuesByConnection = new Map<string, string[]>();
  for (const link of links ?? []) {
    const list = queuesByConnection.get(link.whatsapp_connection_id) ?? [];
    list.push(link.queue_id);
    queuesByConnection.set(link.whatsapp_connection_id, list);
  }

  return connections
    .filter((c) => {
      const queues = queuesByConnection.get(c.id);
      return !queues || queues.length === 0 || queues.some((q) => myQueues.has(q));
    })
    .map(toOption);
}

export function useMultiplixSendConnections() {
  return useQuery({
    queryKey: ['multiplix-send-connections'],
    queryFn: fetchMultiplixSendConnections,
    staleTime: 30_000,
  });
}
