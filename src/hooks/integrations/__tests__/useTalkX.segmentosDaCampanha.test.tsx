/**
 * X057 — a VOLTA dos vários segmentos por campanha.
 *
 * A ida já estava pronta: o wizard manda `segment_ids`,
 * `save_talkx_campaign_draft` valida e chama `talkx_sync_campaign_segments`,
 * que grava a lista ordenada em `public.talkx_campaign_segments`.
 *
 * A volta não existia. `public.talkx_campaigns` NÃO tem coluna `segment_ids`
 * (conferido no banco oficial), e a query de campanhas pedia só `select('*')`.
 * Resultado: `campaign.segment_ids` chegava `undefined` e os dois leitores
 * caíam no `segment_id` espelhado (o primeiro da lista):
 *   - `useCampaignEditor.ts` (semente de `segmentIds`) → reabrir uma campanha
 *     de 3 segmentos mostrava 1 e salvar de novo apagava os outros 2;
 *   - `TalkXCampaignScheduled.tsx` → "1 segmento(s)" para qualquer campanha.
 *
 * Aceite: a lista volta do banco, na ordem de `position`, e a campanha legada
 * (só `segment_id`, sem linha na tabela) continua com o fallback intacto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => {
  const state = {
    subscribeCb: undefined as undefined | ((s: string) => void),
    updateCb: undefined as undefined | ((payload: unknown) => void),
    selectArg: undefined as undefined | string,
    selectResult: { data: [] as unknown[] },
  };
  const channel = { on: vi.fn(), subscribe: vi.fn() };
  const queryChain = { select: vi.fn(), order: vi.fn() };
  const supabase = { channel: vi.fn(), removeChannel: vi.fn(), from: vi.fn() };
  return { state, channel, queryChain, supabase };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: h.supabase }));

import { comSegmentIdsDoEmbed, useTalkX } from '../useTalkX';

/** Linha crua como o PostgREST devolve, com o embed dos segmentos. */
const linhaDeCampanha = (extra: Record<string, unknown>) => ({
  id: 'camp-1',
  name: 'Campanha de 3 segmentos',
  message_template: 'oi',
  variables_config: [],
  typing_delay_min: 1,
  typing_delay_max: 2,
  send_interval_min: 1,
  send_interval_max: 2,
  status: 'draft',
  total_recipients: 10,
  sent_count: 0,
  failed_count: 0,
  delivered_count: 0,
  whatsapp_connection_id: null,
  created_by: null,
  started_at: null,
  completed_at: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  media_url: null,
  media_type: null,
  scheduled_at: null,
  audience_source: 'segment',
  ...extra,
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const flush = () => act(async () => {
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
  await Promise.resolve();
});

describe('useTalkX — a lista de segmentos volta do banco (X057)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    h.state.subscribeCb = undefined;
    h.state.updateCb = undefined;
    h.state.selectArg = undefined;
    h.state.selectResult = { data: [] };
    h.channel.on.mockReset().mockImplementation(
      (_type: string, filter: unknown, cb: (p: unknown) => void) => {
        if ((filter as { event?: string }).event === 'UPDATE') h.state.updateCb = cb;
        return h.channel;
      },
    );
    h.channel.subscribe.mockReset().mockImplementation((cb?: (s: string) => void) => {
      h.state.subscribeCb = cb;
      return h.channel;
    });
    h.queryChain.select.mockReset().mockImplementation((arg?: string) => {
      if (typeof arg === 'string' && h.state.selectArg === undefined) h.state.selectArg = arg;
      return h.queryChain;
    });
    h.queryChain.order.mockReset().mockImplementation(() => Promise.resolve(h.state.selectResult));
    h.supabase.from.mockReset().mockReturnValue(h.queryChain);
    h.supabase.channel.mockReset().mockReturnValue(h.channel);
    h.supabase.removeChannel.mockReset().mockResolvedValue('ok');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pede o embed de talkx_campaign_segments (sem ele a lista nunca chega)', async () => {
    renderHook(() => useTalkX(), { wrapper });
    await flush();
    // Antes da correção o select era apenas '*'.
    expect(h.state.selectArg).toContain('talkx_campaign_segments(segment_id, position)');
  });

  it('devolve segment_ids na ordem de position, não na ordem das linhas', async () => {
    h.state.selectResult = {
      data: [linhaDeCampanha({
        segment_id: 'seg-a',
        talkx_campaign_segments: [
          { segment_id: 'seg-c', position: 3 },
          { segment_id: 'seg-a', position: 1 },
          { segment_id: 'seg-b', position: 2 },
        ],
      })],
    };
    const { result } = renderHook(() => useTalkX(), { wrapper });
    await flush();
    // Antes: undefined → o leitor mostrava só 'seg-a' (o segment_id espelhado).
    expect(result.current.campaigns[0].segment_ids).toEqual(['seg-a', 'seg-b', 'seg-c']);
    // A chave crua do embed não vaza para quem consome a campanha.
    expect(result.current.campaigns[0]).not.toHaveProperty('talkx_campaign_segments');
  });

  it('campanha legada (sem linha na tabela) mantém o fallback do segment_id', async () => {
    h.state.selectResult = {
      data: [linhaDeCampanha({ segment_id: 'seg-legado', talkx_campaign_segments: [] })],
    };
    const { result } = renderHook(() => useTalkX(), { wrapper });
    await flush();
    // `null`, não `[]`: com `[]` o `?? ` do leitor não cairia no segment_id
    // e a campanha antiga apareceria sem nenhum segmento.
    expect(result.current.campaigns[0].segment_ids).toBeNull();
    expect(result.current.campaigns[0].segment_id).toBe('seg-legado');
  });

  it('UPDATE de realtime (que não traz segmentos) não apaga a lista já lida', async () => {
    h.state.selectResult = {
      data: [linhaDeCampanha({
        segment_id: 'seg-a',
        talkx_campaign_segments: [
          { segment_id: 'seg-a', position: 1 },
          { segment_id: 'seg-b', position: 2 },
        ],
      })],
    };
    const { result } = renderHook(() => useTalkX(), { wrapper });
    await flush();
    expect(result.current.campaigns[0].segment_ids).toEqual(['seg-a', 'seg-b']);

    act(() => {
      h.state.subscribeCb?.('SUBSCRIBED');
      h.state.updateCb?.({ new: { id: 'camp-1', status: 'scheduled', sent_count: 0 } });
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });

    expect(result.current.campaigns[0].status).toBe('scheduled');
    expect(result.current.campaigns[0].segment_ids).toEqual(['seg-a', 'seg-b']);
  });
});

describe('comSegmentIdsDoEmbed — bordas do derivado', () => {
  it('linha sem embed volta intacta (nada é derivado nem apagado)', () => {
    const linha = { id: 'x', segment_id: 'seg-a' };
    expect(comSegmentIdsDoEmbed(linha)).toEqual(linha);
  });

  it('descarta segment_id nulo ou vazio dentro do embed', () => {
    const derivado = comSegmentIdsDoEmbed<Record<string, unknown>>({
      id: 'x',
      talkx_campaign_segments: [
        { segment_id: 'seg-a', position: 1 },
        { segment_id: null, position: 2 },
        { segment_id: '', position: 3 },
      ],
    });
    expect(derivado.segment_ids).toEqual(['seg-a']);
  });

  it('embed só com linha inválida vira null, não lista vazia', () => {
    const derivado = comSegmentIdsDoEmbed<Record<string, unknown>>({
      id: 'x',
      talkx_campaign_segments: [{ segment_id: null, position: 1 }],
    });
    expect(derivado.segment_ids).toBeNull();
  });
});
