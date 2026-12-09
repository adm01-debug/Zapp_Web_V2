import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '@/test/mocks/queryClient';

/**
 * X157 — as 8 abas endereçáveis da Tela 13 (Campanha Pausada).
 *
 * Aceite da spec (`docs/talkx/v4/etapas/F11-acompanhar-campanha.md`):
 *  - as 8 abas existem, na ordem, sem nenhuma vazia;
 *  - cada aba tem endereço próprio (`&ptab=...`) e `&ptab=historico` abre o Histórico;
 *  - Agendamentos de campanha sem recorrência mostra "Envio único".
 */
const h = vi.hoisted(() => ({
  campaigns: [] as Array<Record<string, unknown>>,
  checklist: {
    items: [] as Array<Record<string, unknown>>,
    isLoading: false, isError: false, isSaving: false, openCount: 2,
    toggle: vi.fn(),
  },
  precheck: null as unknown,
  progress: {
    rows: [{ id: 'seg-1', segmentId: 'seg-1', label: 'VIP', position: 1, total: 40, sent: 10, remaining: 29, percent: 25, done: false }],
    data: [{ segment_id: 'seg-1', position: 1, total: 40, sent: 10, delivered: 8, failed: 0, remaining: 29, percent: 25, status: 'running', total_segments: 1, pending_segments: 1 }],
    isLoading: false, isError: false, error: null as Error | null,
    refetch: vi.fn(),
  },
  messages: {
    items: [] as Array<Record<string, unknown>>, isLoading: false, isFetching: false, isError: false, error: null as Error | null,
    refetch: vi.fn(), hasMore: false, isLoadingMore: false, loadMore: vi.fn(),
  },
  recipients: {
    rows: [] as Array<Record<string, unknown>>, kpis: {}, total: 0, hasMore: false,
    isLoading: false, isFetching: false, isError: false, error: null as Error | null,
    refetch: vi.fn(), loadMore: vi.fn(),
  },
  timeline: {
    items: [] as Array<Record<string, unknown>>, isLoading: false, isFetching: false, isError: false, error: null as Error | null,
    refetch: vi.fn(), hasMore: false, isLoadingMore: false, loadMore: vi.fn(),
  },
  updateCampaignLimits: { mutateAsync: vi.fn(), isPending: false },
}));

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({
    campaigns: h.campaigns,
    isLoading: false, isError: false, error: null, isFetching: false,
    refetchCampaigns: vi.fn(),
    startCampaign: vi.fn(), pauseCampaign: vi.fn(), cancelCampaign: vi.fn(),
    updateCampaign: { mutateAsync: vi.fn() },
    updateCampaignLimits: h.updateCampaignLimits,
  }),
}));
vi.mock('@/hooks/integrations/useTalkXResumeChecklist', () => ({
  useTalkXResumeChecklist: () => h.checklist,
}));
vi.mock('@/hooks/integrations/useTalkXServerResumePrecheck', () => ({
  useTalkXServerResumePrecheck: () => ({ precheck: h.precheck, isLoading: false }),
}));
vi.mock('@/hooks/integrations/useTalkXSegmentProgress', () => ({
  useTalkXSegmentProgress: () => h.progress,
}));
vi.mock('@/hooks/integrations/useTalkXCampaignMessagesPage', () => ({
  useTalkXCampaignMessagesPage: () => h.messages,
}));
vi.mock('@/hooks/integrations/useTalkXRecipientsPage', () => ({
  useTalkXRecipientsPage: () => h.recipients,
}));
vi.mock('@/hooks/integrations/useTalkXCampaignTimeline', () => ({
  TIMELINE_PREVIEW_SIZE: 6,
  useTalkXCampaignTimeline: () => h.timeline,
}));
vi.mock('@/lib/supabaseHelpers', () => {
  const result = { data: [], error: null, count: 0 };
  type Chain = Record<string, unknown>;
  const chain = (): Chain => ({
    select: () => chain(), eq: () => chain(), neq: () => chain(), order: () => chain(),
    limit: () => chain(), range: () => chain(), in: () => chain(), is: () => chain(),
    ilike: () => chain(), or: () => chain(), not: () => chain(), filter: () => chain(),
    maybeSingle: async () => ({ data: null, error: null }),
    single: async () => ({ data: null, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  });
  return { fromTable: () => chain(), supabase: {} };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { TalkXCampaignPaused } from '../TalkXCampaignPaused';
import { TALKX_PAUSED_TABS, TALKX_PAUSED_TAB_LABELS } from '../talkxRoute';

const PAUSED_CAMPAIGN = {
  id: 'camp-pausada-1',
  name: 'Reativacao de Leads',
  status: 'paused',
  created_by_name: 'Ana Souza',
  paused_at: '2026-12-08T12:00:00.000Z',
  paused_by_name: 'Ana Souza',
  scheduled_at: null,
  send_window_start: '08:00:00',
  send_window_end: '18:00:00',
  send_weekdays: [1, 2, 3, 4, 5],
  schedule_timezone: 'America/Sao_Paulo',
  business_hours_only: false,
  recurrence_frequency: null,
  recurrence_weekdays: null,
  recurrence_end_at: null,
  recurrence_next_campaign_id: null,
  segment_id: 'seg-1',
  template_id: null,
  total_recipients: 40,
  sent_count: 10,
  failed_count: 0,
  delivered_count: 8,
  read_count: 5,
  replied_count: 2,
  suppressed_count: 1,
  ab_enabled: false,
  ab_metric: null,
  ab_min_sample: 30,
  speed_profile: 'moderate',
  revision: 3,
  daily_limit: 200,
  hourly_limit: 40,
  min_delay_seconds: 8,
  max_delay_seconds: 20,
};

function view() {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TalkXCampaignPaused
        campaignId="camp-pausada-1"
        pausedByName="Ana Souza"
        onBack={vi.fn()}
        onStatusChange={vi.fn()}
      />
    </QueryClientProvider>
  );
}

function tablist() {
  return screen.getByRole('tablist');
}

function openTab(label: string) {
  const button = within(tablist()).getByRole('tab', { name: label });
  fireEvent.click(button);
  return button;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  h.campaigns = [PAUSED_CAMPAIGN];
  h.messages.items = [{
    id: 'msg-1',
    status: 'sent',
    personalized_message: 'Ola Ana, segue a proposta da Promo.',
    sent_at: '2026-12-08T12:10:00.000Z',
    delivered_at: '2026-12-08T12:10:05.000Z',
    updated_at: '2026-12-08T12:10:05.000Z',
    contacts: { name: 'Ana Souza', phone: '5511999999999' },
  }];
  h.precheck = {
    canResume: true, blockers: [], connectionStatus: 'connected',
    windowOpen: true, suppressedPendingRecipients: 1,
  };
});

describe('Tela 13 — 8 abas endereçáveis (X157)', () => {
  it('mostra as 8 abas na ordem da spec', () => {
    render(view());
    const labels = within(tablist()).getAllByRole('tab').map((tab) => tab.textContent?.trim());
    expect(labels).toEqual(TALKX_PAUSED_TABS.map((id) => TALKX_PAUSED_TAB_LABELS[id]));
    expect(labels).toHaveLength(8);
  });

  it('&ptab=historico abre a aba Histórico direto pelo endereço', () => {
    window.history.replaceState(null, '', '/?ptab=historico');
    render(view());

    const historico = within(tablist()).getByRole('tab', { name: TALKX_PAUSED_TAB_LABELS.historico });
    expect(historico.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Linha do Tempo da Campanha')).toBeTruthy();
  });

  it('a aba Agendamentos de campanha sem recorrência mostra "Envio único"', () => {
    render(view());
    openTab(TALKX_PAUSED_TAB_LABELS.agendamentos);
    expect(screen.getByText('Envio único')).toBeTruthy();
  });

  it('nenhuma das 8 abas abre vazia', () => {
    render(view());
    const expectations: Record<string, string> = {
      'visao-geral': 'Checklist para retomar',
      segmentos: 'Fila por Segmento',
      destinatarios: 'Destinatários',
      mensagens: 'Mensagens por destinatário',
      agendamentos: 'Agendamentos da Campanha',
      analises: 'Total de destinatários',
      historico: 'Linha do Tempo da Campanha',
      configuracoes: 'Configurações da Campanha',
    };

    for (const id of TALKX_PAUSED_TABS) {
      if (id !== TALKX_PAUSED_TABS[0]) openTab(TALKX_PAUSED_TAB_LABELS[id]);
      const marker = expectations[id];
      expect(screen.getAllByText(new RegExp(marker)).length, `${id}: ${marker}`).toBeGreaterThan(0);
    }
  });
});