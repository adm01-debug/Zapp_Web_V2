import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = vi.hoisted(() => ({ pedidos: [] as string[], respostas: {} as Record<string, unknown> }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const cadeia: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'or', 'order', 'limit', 'gt', 'maybeSingle']) cadeia[m] = () => cadeia;
      cadeia.then = (ok: (v: unknown) => void) => {
        banco.pedidos.push(tabela);
        return Promise.resolve({ data: banco.respostas[tabela] ?? null, error: null }).then(ok);
      };
      return cadeia;
    },
  },
}));

import { lerAgentStats } from '@/hooks/gamification/lerAgentStats';
import { conexoesAoAbrir } from '@/lib/conexoesAoAbrir';
import { fetchQueAnotaGravacoes } from '@/lib/escritasRecentes';
import { daFichaDoAtendente } from '@/lib/fichaDoAtendente';
import { queryClient } from '@/lib/queryClient';

describe('leituras conjuntas da abertura do app', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')));
    queryClient.clear();
    banco.pedidos.length = 0;
    banco.respostas = {
      profiles: { id: 'p1', agent_stats: { level: 3 }, agent_achievements: [{ id: 'a1' }], pinned_conversations: [{ contact_id: 'c1' }], conversation_snoozes: [] },
      agent_stats: { level: 4 },
      whatsapp_connections: [
        { id: 'w1', name: 'Vendas', status: 'connected', is_default: true },
        { id: 'w2', name: 'Suporte', status: 'disconnected', is_default: false },
      ],
    };
    return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
  });

  it('pontuação, conquistas, fixadas e adiadas saem de um pedido; a conferência seguinte vai ao banco', async () => {
    const [pontos, conquistas, fixadas, adiadas] = await Promise.all([
      lerAgentStats('p1'),
      daFichaDoAtendente('p1', ['agent_achievements'], ['x'], (f) => f.agent_achievements),
      daFichaDoAtendente('p1', ['pinned_conversations'], ['y'], (f) => f.pinned_conversations),
      daFichaDoAtendente('p1', ['conversation_snoozes'], ['z'], (f) => f.conversation_snoozes),
    ]);
    expect([pontos.data, conquistas?.valor, fixadas?.valor, adiadas?.valor]).toEqual([{ level: 3 }, [{ id: 'a1' }], [{ contact_id: 'c1' }], []]);
    expect(banco.pedidos).toEqual(['profiles']);
    vi.advanceTimersByTime(5 * 60_000);
    expect((await lerAgentStats('p1')).data).toEqual({ level: 4 });
    expect(banco.pedidos).toEqual(['profiles', 'agent_stats']);
  });

  it('perfil sem a parte pedida: a consulta segue sozinha', async () => {
    banco.respostas.profiles = null;
    expect((await lerAgentStats('p1')).data).toEqual({ level: 4 });
  });

  it('conexão padrão e conexões caídas saem de um pedido, e gravação na tabela obriga a reler', async () => {
    const [padrao, caidas] = await Promise.all([
      conexoesAoAbrir((c) => c.is_default === true),
      conexoesAoAbrir((c) => c.status === 'disconnected'),
    ]);
    expect([padrao?.map((c) => c.id), caidas?.map((c) => c.id)]).toEqual([['w1'], ['w2']]);
    expect(banco.pedidos).toEqual(['whatsapp_connections']);
    await vi.advanceTimersByTimeAsync(5);
    await fetchQueAnotaGravacoes('https://x.supabase.co/rest/v1/whatsapp_connections?id=eq.w2', { method: 'PATCH' });
    expect(await conexoesAoAbrir(() => true)).toBeNull();
  });
});
