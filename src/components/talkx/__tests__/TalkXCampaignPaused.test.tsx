import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '@/test/mocks/queryClient';

/**
 * Tela 13 — "Campanha Pausada" (X156 · F11 Acompanhar campanha).
 *
 * O que este teste trava:
 *  - cabeçalho de pausa com o NOME da campanha (antes `paused` abria a tela
 *    "Campanha em Andamento", que nunca dizia de qual campanha se tratava);
 *  - banner âmbar de pausa com a data em que a campanha foi pausada;
 *  - "Retomar campanha" é UM clique, sem modal (decisão do dono, 2026-11-13),
 *    pelo controlador único `useTalkXLifecycle` (X051): o botão espera o
 *    servidor (`startCampaign`) e não duplica o toast dele;
 *  - "Encerrar campanha" abre o diálogo único do ciclo de vida, chama
 *    `cancelCampaign` e só volta para a lista depois que o servidor aceitou;
 *    na falha o erro aparece dentro do diálogo, que continua aberto;
 *  - consulta com erro mostra o erro (e não o conteúdo nem o vazio);
 *  - campanha que saiu de "pausada" por fora avisa o contêiner pai.
 */

type QueryState = {
  campaigns: Array<Record<string, unknown>>;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  isFetching: boolean;
};

const h = vi.hoisted(() => ({
  state: {
    campaigns: [] as Array<Record<string, unknown>>,
    isLoading: false,
    isError: false,
    error: null as Error | null,
    isFetching: false,
  } as QueryState,
  refetchCampaigns: vi.fn(),
  startCampaign: vi.fn(),
  pauseCampaign: vi.fn(),
  cancelCampaign: vi.fn(),
  updateCampaign: { mutateAsync: vi.fn() },
  onBack: vi.fn(),
  onStatusChange: vi.fn(),
  checklistToggle: vi.fn(),
}));

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({
    campaigns: h.state.campaigns,
    isLoading: h.state.isLoading,
    isError: h.state.isError,
    error: h.state.error,
    isFetching: h.state.isFetching,
    refetchCampaigns: h.refetchCampaigns,
    startCampaign: h.startCampaign,
    pauseCampaign: h.pauseCampaign,
    cancelCampaign: h.cancelCampaign,
    updateCampaign: h.updateCampaign,
  }),
}));

// X159 — o checklist vem do hook; o teste da tela só confere que ele é montado e
// que marcar um item chama a gravação com a chave do item.
vi.mock('@/hooks/integrations/useTalkXResumeChecklist', () => ({
  useTalkXResumeChecklist: () => ({
    items: [
      { key: 'segments', title: 'Revisar segmentação dos públicos', subtitle: '1 segmento pendente', verification: 'manual', status: 'pending' },
      { key: 'templates', title: 'Confirmar mensagens e templates', subtitle: 'Template aguardando aprovação', verification: 'auto', status: 'attention' },
      { key: 'limits', title: 'Verificar limites e janelas de envio', subtitle: 'Dentro do limite da conta', verification: 'auto', status: 'ok' },
      { key: 'schedule', title: 'Validar agendamentos', subtitle: 'Próximo envio em 12 min', verification: 'auto', status: 'ok' },
      { key: 'autoresponse', title: 'Revisar respostas automáticas', subtitle: 'Autoresposta de opt-out ativa', verification: 'manual', status: 'pending' },
    ],
    isLoading: false,
    isError: false,
    isSaving: false,
    openCount: 3,
    toggle: h.checklistToggle,
  }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { toast } from 'sonner';
import { TalkXCampaignPaused } from '../TalkXCampaignPaused';

const PAUSED_CAMPAIGN = {
  id: 'camp-pausada-1',
  name: 'Reativação de Leads',
  message_template: 'Olá {{nome}}, sentimos sua falta!',
  variables_config: [],
  typing_delay_min: 1500,
  typing_delay_max: 4000,
  send_interval_min: 8000,
  send_interval_max: 20000,
  status: 'paused',
  total_recipients: 2500,
  sent_count: 1640,
  failed_count: 40,
  delivered_count: 1520,
  whatsapp_connection_id: 'conn-1',
  created_by: 'user-1',
  started_at: '2026-09-06T13:15:00.000Z',
  completed_at: null,
  paused_at: '2026-09-06T14:32:00.000Z',
  created_at: '2026-09-06T12:30:00.000Z',
  updated_at: '2026-09-06T14:32:00.000Z',
  media_url: null,
  media_type: null,
  scheduled_at: null,
  speed_profile: 'moderate',
  revision: 3,
};

function setQueryState(over: Partial<QueryState>) {
  h.state = {
    campaigns: [],
    isLoading: false,
    isError: false,
    error: null,
    isFetching: false,
    ...over,
  };
}

// Os painéis (X160) vêm de um `useQuery` próprio da tela: precisa de QueryClient na árvore.
function view({ pausedByName }: { pausedByName?: string | null } = {}) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TalkXCampaignPaused
        campaignId="camp-pausada-1"
        pausedByName={pausedByName}
        onBack={h.onBack}
        onStatusChange={h.onStatusChange}
      />
    </QueryClientProvider>
  );
}

describe('TalkXCampaignPaused — cabeçalho, banner e ações (Tela 13)', () => {
  beforeEach(() => {
    h.refetchCampaigns.mockClear();
    h.startCampaign.mockReset();
    h.cancelCampaign.mockReset();
    vi.mocked(toast.error).mockClear();
    h.onBack.mockClear();
    h.onStatusChange.mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.warning).mockClear();
  });

  it('cabeçalho nomeia a campanha pausada e o banner mostra a data da pausa', () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    render(view());

    expect(screen.getByText('Campanha Pausada • Reativação de Leads')).toBeTruthy();
    expect(screen.getByText(/Nenhum novo contato será processado/)).toBeTruthy();
    expect(screen.getByText(/Pausada em 06 set 2026/)).toBeTruthy();
    // a campanha está pausada: nada de avisar o pai para navegar
    expect(h.onStatusChange).not.toHaveBeenCalled();
  });

  it('quem pausou é nomeado quando o contêiner resolve paused_by', () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    render(view({ pausedByName: 'Ana Souza' }));

    expect(screen.getByText(/Pausada por Ana Souza em 06 set 2026/)).toBeTruthy();
  });

  it('retomar: UM clique, sem modal (decisão do dono, 2026-11-13); o botão espera o servidor', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    let resolveStart: (v: boolean) => void = () => undefined;
    h.startCampaign.mockImplementation(() => new Promise<boolean>((resolve) => { resolveStart = resolve; }));

    render(view());

    fireEvent.click(screen.getByRole('button', { name: 'Retomar campanha' }));
    expect(h.startCampaign).toHaveBeenCalledWith('camp-pausada-1');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByText('Retomar campanha?')).toBeNull();
    // resposta pendente: o botão fica ocupado e um segundo clique não dispara de novo
    const ocupado = await screen.findByRole('button', { name: 'Retomando…' });
    expect((ocupado as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(ocupado);
    expect(h.startCampaign).toHaveBeenCalledTimes(1);

    await act(async () => { resolveStart(true); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retomar campanha' })).toBeTruthy());
    // um toast só: o de sucesso é do próprio startCampaign (mockado aqui)
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('retomar recusado pelo servidor: sem modal e sem segundo toast (o startCampaign já avisou)', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    h.startCampaign.mockResolvedValue(false);

    render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Retomar campanha' }));

    await waitFor(() => expect(h.startCampaign).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retomar campanha' })).toBeTruthy());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('retomar com a chamada estourando: avisa o operador uma vez', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    h.startCampaign.mockRejectedValue(new Error('falha de rede T13'));

    render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Retomar campanha' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao retomar a campanha.'));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('encerrar: chama o servidor e só volta para a lista depois do aceite', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    let resolveCancel: () => void = () => undefined;
    h.cancelCampaign.mockImplementation(() => new Promise<void>((resolve) => { resolveCancel = resolve; }));

    render(view());

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar campanha' }));
    // diálogo único do ciclo de vida (X051), com o vocabulário da tela e o nome da campanha
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Encerrar campanha?')).toBeTruthy();
    expect(within(dialog).getByText('Reativação de Leads')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    expect(h.cancelCampaign).toHaveBeenCalledWith('camp-pausada-1');
    // o operador não é jogado para a lista antes de o servidor confirmar
    expect(h.onBack).not.toHaveBeenCalled();

    await act(async () => { resolveCancel(); });
    await waitFor(() => expect(h.onBack).toHaveBeenCalledTimes(1));
    expect(toast.warning).toHaveBeenCalledWith('Campanha encerrada.');
    expect(h.startCampaign).not.toHaveBeenCalled();
  });

  it('encerrar com a chamada estourando: erro em português dentro do diálogo, sem navegar', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    h.cancelCampaign.mockRejectedValue(new Error('falha de rede T13'));

    render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar campanha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));

    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Erro ao encerrar a campanha.');
    expect(alerta.textContent).not.toContain('falha de rede T13');
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
    expect(h.onBack).not.toHaveBeenCalled();
    expect(screen.getByText('Encerrar campanha?')).toBeTruthy();
  });

  it('consulta com erro: mostra o erro e não o conteúdo', () => {
    setQueryState({ isError: true, error: new Error('falha exclusiva T13') });
    const { container } = render(view());

    expect(screen.getByText(/Não foi possível carregar/)).toBeTruthy();
    expect(screen.queryByText(/Campanha Pausada/)).toBeNull();
    expect(container.querySelector('[data-talkx-query="content"]')).toBeNull();
  });

  it('sem a campanha na lista: mostra o vazio, não o conteúdo', () => {
    setQueryState({ campaigns: [] });
    const { container } = render(view());

    expect(screen.getByText(/Campanha pausada não encontrada/)).toBeTruthy();
    expect(container.querySelector('[data-talkx-query="content"]')).toBeNull();
  });

  it('campanha retomada por fora: avisa o contêiner pai para navegar', async () => {
    setQueryState({ campaigns: [{ ...PAUSED_CAMPAIGN, status: 'sending', paused_at: null }] });
    render(view());

    await waitFor(() => expect(h.onStatusChange).toHaveBeenCalledTimes(1));
    expect(h.onStatusChange.mock.calls[0][0].status).toBe('sending');
  });
});

describe('TalkXCampaignPaused — checklist para retomar (X159)', () => {
  beforeEach(() => {
    h.checklistToggle.mockClear();
  });

  it('a Visão Geral da tela 13 monta o checklist com os cinco itens', () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    render(view());

    expect(screen.getByText('Checklist para retomar')).toBeTruthy();
    expect(screen.getByText('Revisar segmentação dos públicos')).toBeTruthy();
    expect(screen.getByText('Revisar respostas automáticas')).toBeTruthy();
  });

  it('marcar um item manual chama a gravação com a chave do item', async () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    render(view());

    fireEvent.click(screen.getByRole('checkbox', { name: 'Revisar segmentação dos públicos' }));
    await waitFor(() => expect(h.checklistToggle).toHaveBeenCalledWith('segments', true));
  });
});
/**
 * X160 — a tela 13 monta a "Linha do Tempo da Campanha" restrita ao ciclo de vida.
 * O defeito que este caso trava: os painéis do X160 (resumo, métricas) estavam na tela
 * e a linha do tempo continuava sem montagem nenhuma fora do Monitor.
 */
describe('TalkXCampaignPaused — linha do tempo da campanha (X160)', () => {
  it('monta o card "Linha do Tempo da Campanha" na Visão Geral', () => {
    setQueryState({ campaigns: [PAUSED_CAMPAIGN] });
    render(view());

    const card = screen.getByText('Linha do Tempo da Campanha').closest('section') as HTMLElement;
    expect(card).toBeTruthy();
    // A tela 13 não é o Monitor: o título operacional não aparece aqui.
    expect(screen.queryByText('Linha do Tempo Operacional')).toBeNull();
  });
});
