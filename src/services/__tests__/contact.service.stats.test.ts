import { beforeEach, describe, expect, it, vi } from 'vitest';

type Linha = Record<string, string | null>;
const banco = vi.hoisted(() => ({ pedidos: [] as string[], messages: [] as Record<string, string | null>[], conversation_sla: [] as Record<string, string | null>[], teto: 1000 }));

// PostgREST mínimo: gte/lt/order/limit, contagem exata e teto de linhas por resposta.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: 'messages' | 'conversation_sla' | 'csat_surveys') => ({
      select: (_colunas: string, opcoes: { count?: string; head?: boolean } = {}) => {
        banco.pedidos.push(`${opcoes.head ? 'HEAD' : 'GET'} ${tabela}`);
        let linhas: Linha[] = tabela === 'csat_surveys' ? [] : [...banco[tabela]];
        let limite = banco.teto;
        const cadeia = {
          eq: () => cadeia,
          gte: (c: string, v: string) => { linhas = linhas.filter((l) => (l[c] ?? '') >= v); return cadeia; },
          lt: (c: string, v: string) => { linhas = linhas.filter((l) => l[c] !== null && (l[c] as string) < v); return cadeia; },
          order: (c: string, { ascending }: { ascending: boolean }) => {
            linhas.sort((a, b) => (ascending ? 1 : -1) * (a[c] ?? '').localeCompare(b[c] ?? ''));
            return cadeia;
          },
          limit: (n: number) => { limite = Math.min(n, banco.teto); return cadeia; },
          then: (ok: (v: unknown) => void) => ok({ data: opcoes.head ? null : linhas.slice(0, limite), count: opcoes.count ? linhas.length : null, error: null }),
        };
        return cadeia;
      },
    }),
  },
}));

import { ContactService } from '@/services/contact.service';

const dias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

describe('ContactService.fetchStats — contagens em 4 pedidos', () => {
  beforeEach(() => {
    banco.pedidos.length = 0;
    banco.teto = 1000;
    banco.messages = [
      { created_at: dias(100), sender: 'contact' }, { created_at: dias(99.5), sender: 'agent' },
      { created_at: dias(45), sender: 'contact' }, { created_at: dias(40), sender: 'contact' },
      { created_at: dias(3), sender: 'contact' }, { created_at: dias(2), sender: 'contact' }, { created_at: dias(1), sender: 'contact' },
    ];
    banco.conversation_sla = [{ first_message_at: dias(100) }, { first_message_at: dias(45) }, { first_message_at: dias(2) }, { first_message_at: dias(1) }, { first_message_at: null }];
  });

  it('totais, variação de 30 dias e tempo de resposta iguais aos das contagens separadas', async () => {
    const stats = await ContactService.fetchStats('c-1');
    expect(stats).toMatchObject({
      totalMessages: 7, messagesChangePercent: 50, // 3 agora contra 2 antes
      totalConversations: 5, conversationsChangePercent: 100, // 2 contra 1
      avgResponseTimeMinutes: 720,
    });
    expect(banco.pedidos).toEqual(['GET messages', 'GET messages', 'GET conversation_sla', 'GET csat_surveys']);
  });

  it('resposta cortada pelo teto do banco volta às contagens exatas', async () => {
    banco.teto = 2;
    const stats = await ContactService.fetchStats('c-1');
    expect(stats.messagesChangePercent).toBe(50);
    expect(stats.totalMessages).toBe(7);
    expect(banco.pedidos.filter((p) => p === 'HEAD messages')).toHaveLength(2);
  });
});
