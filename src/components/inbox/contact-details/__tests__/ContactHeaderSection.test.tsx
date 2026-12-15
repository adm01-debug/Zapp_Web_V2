import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ContactHeaderSection } from '../ContactHeaderSection';
import type { Conversation } from '@/types/chat';

// Hooks dos componentes resgatados no painel do contato (AnalysisBadges,
// BusinessHoursBadge, CRMSyncButton): devolvem vazio para o teste olhar só o
// que ele afirma.

// O cabeçalho calcula o engajamento a partir das estatísticas REAIS do contato
// (useContactStats -> engagementScore). Os testes de badge dirigem a pontuação
// por aqui; o padrão são estatísticas de contato muito engajado (score 100):
// volume 200 msg (40) + 10 conversas (25) + resposta em 10 min (20) + CSAT 5 (15).
type StatsMock = { data: unknown; isLoading: boolean; isError: boolean };
const STATS_PADRAO: StatsMock = {
  data: { totalMessages: 200, totalConversations: 10, avgResponseTimeMinutes: 10, csatAverage: 5, csatCount: 3 },
  isLoading: false,
  isError: false,
};
let statsMock: StatsMock = STATS_PADRAO;
const comStats = (data: unknown) => { statsMock = { data, isLoading: false, isError: false }; };
vi.mock('@/hooks/crm/useContactStats', () => ({
  useContactStats: () => statsMock,
}));
vi.mock('@/hooks/chat/useLatestAnalysis', () => ({ useLatestAnalysis: () => ({ data: null }) }));
vi.mock('@/hooks/business/useBusinessHoursCheck', () => ({ useBusinessHoursCheck: () => ({ data: null }) }));

// Minimal mocks
let crm360DataMock: unknown = null;
vi.mock('@/hooks/crm/useExternalContact360', () => ({
  useExternalContact360: () => ({ data: crm360DataMock }),
}));

vi.mock('@/integrations/supabase/externalClient', () => ({
  isExternalConfigured: false,
}));
vi.mock('@/hooks/system/useFeatureFlag', () => ({ useFeatureFlag: (_key: string, fallback = false) => fallback }));
vi.mock('@/hooks/system/useCRMIntegrationEnabled', () => ({ useCRMIntegrationEnabled: () => true }));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/hooks/chat/useConversationActions', () => ({
  useConversationActions: () => ({
    isFavorite: () => false,
    favoriteContact: vi.fn(),
    unfavoriteContact: vi.fn(),
  }),
}));

vi.mock('@/hooks/integrations/useSyncToCRM', () => ({
  useSyncToCRM: () => ({ syncConversation: vi.fn(), syncConversationAsync: vi.fn(), isSyncing: false, isConfigured: false }),
}));

const baseContact = {
  id: 'c1',
  name: 'Maria Silva',
  phone: '+5511999999999',
  email: 'maria@test.com',
};

const baseEnriched = {
  channel_type: 'whatsapp',
  ai_sentiment: 'positive' as const,
  ai_priority: 'high' as const,
  company: 'TechCo',
  job_title: 'CTO',
  contact_type: 'customer' as const,
  nickname: null,
  surname: null,
  tags: [],
};

describe('ContactHeaderSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    crm360DataMock = null;
    statsMock = STATS_PADRAO;
  });

  // ========== RENDERING ==========
  it('renders contact first name', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  it('renders company name', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('TechCo')).toBeInTheDocument();
  });

  it('does not render phone number or WhatsApp link', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.queryByText('+5511999999999')).not.toBeInTheDocument();
  });

  it('mostra o chip de sentimento com TEXTO (positivo/neutro/negativo) — §5.3 revisto no cartão do painel mobile', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    // ai_sentiment legado em inglês ('positive') passa por normalizeSentiment
    // e cai no rótulo canônico pt-BR.
    const chip = screen.getByTestId('contact-sentiment-chip');
    expect(chip).toHaveTextContent('Positivo');
    // Texto, não só cor: o rótulo é legível sem depender da tinta.
    expect(chip.textContent).toBe('Positivo');
  });

  it('renders priority badge', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('Alta prioridade')).toBeInTheDocument();
  });

  it('renders contact type badge', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('Cliente')).toBeInTheDocument();
  });

  // ========== EDIT ACTION ==========
  it('aceita prop onQuickAction sem crash', () => {
    const mockAction = vi.fn();
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={baseEnriched}
        onQuickAction={mockAction}
      />
    );
    // Verifica que o componente renderiza com o prop — o dispatch real requer Radix portal
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  // ========== COMPACT MODE ==========
  it('renders compact header', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={baseEnriched}
        isCompact={true}
      />
    );
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  it('shows company in compact mode', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={baseEnriched}
        isCompact={true}
      />
    );
    expect(screen.getByText('TechCo')).toBeInTheDocument();
  });

  // ========== NULL ENRICHED DATA ==========
  it('renders without enriched data', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={null} />);
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  it('renders without enriched data as undefined', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={undefined} />);
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  // ========== AVATAR FALLBACK ==========
  it('renders initials in avatar fallback', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={null} />);
    expect(screen.getByText('MS')).toBeInTheDocument();
  });

  it('cai em "Sem nome" quando o nome do contato e so espacos', () => {
    render(<ContactHeaderSection contact={{ ...baseContact, name: '   ' }} enrichedData={null} />);
    expect(screen.getByText('Sem nome')).toBeInTheDocument();
  });

  // ========== SINGLE NAME ==========
  it('handles single-word name', () => {
    render(
      <ContactHeaderSection
        contact={{ ...baseContact, name: 'Zé' }}
        enrichedData={null}
      />
    );
    expect(screen.getByText('Zé')).toBeInTheDocument();
  });

  // ========== COLLAPSE ALL ==========
  it('shows collapse button when hasExpandedSections', async () => {
    const mockCollapse = vi.fn();
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={null}
        hasExpandedSections={true}
        onCollapseAll={mockCollapse}
      />
    );
    // Radix DropdownMenu abre com pointerDown (não click) no trigger
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Mais' }), { button: 0, ctrlKey: false });
    expect(await screen.findByText('Recolher seções')).toBeInTheDocument();
  });

  it('does not show collapse button when hasExpandedSections is false', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={null}
        hasExpandedSections={false}
      />
    );
    // Sem hasExpandedSections, o item não existe no dropdown
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Mais' }), { button: 0, ctrlKey: false });
    expect(screen.queryByText('Recolher seções')).not.toBeInTheDocument();
  });

  // ========== NO EMAIL ==========
  it('disables email button when no email', () => {
    render(
      <ContactHeaderSection
        contact={{ ...baseContact, email: undefined }}
        enrichedData={null}
      />
    );
    const buttons = screen.getAllByRole('button');
    const disabledBtn = buttons.find(b => b.hasAttribute('disabled'));
    expect(disabledBtn).toBeTruthy();
  });

  // ========== ENGAGEMENT SCORE ==========
  it('shows engagement score badge', () => {
    // STATS_PADRAO = contato muito engajado: 40 + 25 + 20 + 15 = 100
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('pontuação menor quando o histórico real do contato é fraco', () => {
    // 10 msg (2) + 1 conversa (2,5) + nenhuma resposta medida (0) = 4,5 -> 5
    comStats({ totalMessages: 10, totalConversations: 1, avgResponseTimeMinutes: 0, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('sem histórico de conversa o cabeçalho não mostra pontuação inventada', () => {
    comStats({ totalMessages: 0, totalConversations: 0, avgResponseTimeMinutes: 0, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.queryByTestId('contact-engagement-badge')).not.toBeInTheDocument();
  });

  it('erro ao buscar estatísticas: nenhuma pontuação é exibida', () => {
    statsMock = { data: undefined, isLoading: false, isError: true };
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.queryByTestId('contact-engagement-badge')).not.toBeInTheDocument();
  });

  // ========== APELIDO (paridade com o nome exibido na lista de conversas) ==========
  it('prioriza o apelido (enrichedData.nickname) sobre o primeiro nome quando preenchido', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, nickname: 'Mari' }}
      />
    );
    expect(screen.getByText('Mari')).toBeInTheDocument();
    expect(screen.queryByText('Maria')).not.toBeInTheDocument();
  });

  it('cai no primeiro nome quando o apelido e so espacos', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, nickname: '   ' }}
      />
    );
    expect(screen.getByText('Maria')).toBeInTheDocument();
  });

  it('usa o apelido tambem no modo compacto', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, nickname: 'Mari' }}
        isCompact={true}
      />
    );
    expect(screen.getByText('Mari')).toBeInTheDocument();
  });

  // ========== SELO VIP — fonte é contacts.tags, a mesma que o botão grava (#241) ==========
  it('mostra o selo VIP quando a tag vip está em contacts.tags (case-insensitive)', () => {
    render(
      <ContactHeaderSection
        contact={{ ...baseContact, tags: ['vip'] }}
        enrichedData={baseEnriched}
      />
    );
    expect(screen.getByText('VIP')).toBeInTheDocument();
  });

  it('prop tags (tags vivas do hook) tem prioridade e também liga o selo', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={baseEnriched}
        tags={['VIP']}
      />
    );
    expect(screen.getByText('VIP')).toBeInTheDocument();
  });

  it('NAO mostra o selo por relationship_score alto do CRM sem a tag (fonte antiga removida)', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: null, apelido: null, relationship_score: 95 }, company: null };
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.queryByText('VIP')).not.toBeInTheDocument();
  });

  it('mostra a coroa no modo compacto quando a tag VIP está presente', () => {
    const { container } = render(
      <ContactHeaderSection
        contact={{ ...baseContact, tags: ['VIP'] }}
        enrichedData={baseEnriched}
        isCompact={true}
      />
    );
    expect(container.querySelector('svg.lucide-crown')).toBeTruthy();
  });

  // ========== NOME DE TRATAMENTO DO CRM x APELIDO (sem duplicar a mesma palavra) ==========
  it('nao repete a legenda do CRM quando e igual ao apelido ja exibido no titulo', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: 'Mari', apelido: null, relationship_score: 10 }, company: null };
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, nickname: 'Mari' }}
      />
    );
    expect(screen.getByText('Mari')).toBeInTheDocument();
    expect(screen.queryByText('"Mari"')).not.toBeInTheDocument();
  });

  it('nao repete a legenda quando e igual ao primeiro nome (sem apelido local)', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: 'Maria', apelido: null, relationship_score: 10 }, company: null };
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(screen.queryByText('"Maria"')).not.toBeInTheDocument();
  });

  it('nao repete a legenda quando difere so por acento/caixa (auditoria 2026-09-26)', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: 'JOSÉ', apelido: null, relationship_score: 10 }, company: null };
    render(<ContactHeaderSection contact={{ ...baseContact, name: 'Jose Souza' }} enrichedData={baseEnriched} />);
    expect(screen.getByText('Jose')).toBeInTheDocument();
    expect(screen.queryByText('"JOSÉ"')).not.toBeInTheDocument();
  });

  it('cai no apelido do CRM quando nome_tratamento e so espacos', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: '   ', apelido: 'Zeca', relationship_score: 10 }, company: null };
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.getByText('"Zeca"')).toBeInTheDocument();
  });

  it('mostra a legenda do CRM quando e diferente do nome exibido no titulo', () => {
    crm360DataMock = { found: true, contact: { nome_tratamento: 'Dona Maria', apelido: null, relationship_score: 10 }, company: null };
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, nickname: 'Mari' }}
      />
    );
    expect(screen.getByText('Mari')).toBeInTheDocument();
    expect(screen.getByText('"Dona Maria"')).toBeInTheDocument();
  });

  // ========== LOGO DA EMPRESA ==========
  it('mostra o círculo com iniciais da empresa quando há nome mas nenhuma logo do CRM', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, company: 'Tech Corp' }}
      />
    );
    expect(screen.getByText('Tech Corp')).toBeInTheDocument();
    expect(screen.getByTitle('Tech Corp')).toHaveTextContent('TC');
  });

  it('nao mostra logo nem nome de empresa quando nao ha empresa', () => {
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={{ ...baseEnriched, company: null }}
      />
    );
    expect(screen.queryByText('TechCo')).not.toBeInTheDocument();
  });

  // ========== ÚLTIMO CONTATO ==========
  it('mostra a data do último contato quando a conversation tem updatedAt', () => {
    const conversation = { updatedAt: new Date('2026-09-22T10:00:00Z') } as unknown as Conversation;
    render(
      <ContactHeaderSection
        contact={baseContact}
        enrichedData={baseEnriched}
        conversation={conversation}
      />
    );
    expect(screen.getByText('22/09/2026')).toBeInTheDocument();
  });

  it('nao mostra a data do ultimo contato quando conversation nao e fornecida', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    expect(screen.queryByText(/^\d{2}\/\d{2}\/\d{4}$/)).not.toBeInTheDocument();
  });

  it('nao quebra o render quando updatedAt e uma data invalida', () => {
    const conversation = { updatedAt: new Date('invalid') } as unknown as Conversation;
    expect(() =>
      render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} conversation={conversation} />)
    ).not.toThrow();
    expect(screen.queryByText(/^\d{2}\/\d{2}\/\d{4}$/)).not.toBeInTheDocument();
  });

  // ========== BADGE CONTRASTE WCAG 1.4.3 ==========
  // Tokens brutos falham 4.5:1 com texto branco; getScoreBadgeBg usa L reduzido.
  // Ratios verificados matematicamente (HSL→RGB→luminância IEC 61966-2-1):
  //   hsl(160 70% 28%) → L≈0.1461 → 5.35:1 ✅
  //   hsl(38 90% 32%)  → L≈0.1634 → 4.92:1 ✅
  //   hsl(0 84% 48%)   → L≈0.1660 → 4.86:1 ✅

  // Smoke: prova que jsdom/cssstyle processa inline styles corretamente.
  it('smoke: inline styles são processadas pelo jsdom (assertion positiva + negativa)', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('100');
    // Positiva: badge tem a cor correta para score=100 (hot)
    expect(badge).toHaveStyle('background-color: hsl(160 70% 28%)');
    // Negativa: toHaveStyle distingue valores distintos
    expect(badge).not.toHaveStyle('background-color: hsl(38 90% 32%)');
  });

  it('badge de alto engajamento usa cor acessível (hsl 160 70% 28%, ~5.35:1 com branco)', () => {
    // STATS_PADRAO -> score 100 (alto)
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('100');
    expect(badge).toHaveStyle('background-color: hsl(160 70% 28%)');
  });

  it('badge de alto engajamento usa texto branco (necessário para ratio WCAG)', () => {
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('100');
    expect(badge).toHaveStyle('color: rgb(255, 255, 255)');
  });

  it('badge usa cor de alto engajamento na fronteira exata score=80', () => {
    // 200 msg (40) + 8 conversas (20) + resposta em 10 min (20) + sem CSAT (0) = 80
    comStats({ totalMessages: 200, totalConversations: 8, avgResponseTimeMinutes: 10, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('80');
    expect(badge).toHaveStyle('background-color: hsl(160 70% 28%)');
  });

  it('badge de médio engajamento usa cor acessível (hsl 38 90% 32%, ~4.92:1 com branco)', () => {
    // 200 msg (40) + 4 conversas (10) + nenhuma resposta medida (0) = 50 -> faixa média
    comStats({ totalMessages: 200, totalConversations: 4, avgResponseTimeMinutes: 0, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('50');
    expect(badge).toHaveStyle('background-color: hsl(38 90% 32%)');
  });

  it('badge de baixo engajamento usa cor acessível (hsl 0 84% 48%)', () => {
    // 10 msg (2) + 1 conversa (2,5) = 5 -> faixa baixa (antes da fórmula real,
    // o cabeçalho partia de 50 fixo e este ramo era inalcançável)
    comStats({ totalMessages: 10, totalConversations: 1, avgResponseTimeMinutes: 0, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('5');
    expect(badge).toHaveStyle('background-color: hsl(0 84% 48%)');
    expect(badge).not.toHaveStyle('background-color: hsl(38 90% 32%)');
  });

  it('badge usa cor de médio engajamento na fronteira score=75 (abaixo do limiar hot 80)', () => {
    // 200 msg (40) + 6 conversas (15) + resposta em 10 min (20) = 75; 75 < 80 → warm
    comStats({ totalMessages: 200, totalConversations: 6, avgResponseTimeMinutes: 10, csatAverage: null, csatCount: 0 });
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} />);
    const badge = screen.getByText('75');
    expect(badge).toHaveStyle('background-color: hsl(38 90% 32%)');
    expect(badge).not.toHaveStyle('background-color: hsl(160 70% 28%)');
  });

  // ── linha de presença real (contacts.presence_status / presence_updated_at / last_seen_at) ──
  // Mesma fonte/limiar do cabeçalho do chat; sem sinal, o painel não desenha linha.

  it('presença online recente no painel: mostra "Online"', () => {
    const conversation = {
      contact: {
        id: 'c1',
        presence_status: 'online',
        presence_updated_at: new Date(Date.now() - 30_000).toISOString(),
      },
    } as unknown as Conversation;
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} conversation={conversation} />);
    expect(screen.getByTestId('contact-presence')).toHaveTextContent('Online');
  });

  it('presença online antiga no painel: nenhuma linha de presença (estado neutro atual)', () => {
    const conversation = {
      contact: {
        id: 'c1',
        presence_status: 'online',
        presence_updated_at: new Date(Date.now() - 5 * 60_000).toISOString(),
      },
    } as unknown as Conversation;
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} conversation={conversation} />);
    expect(screen.queryByTestId('contact-presence')).not.toBeInTheDocument();
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
  });

  it('last_seen_at no painel: mostra "Visto por último há X"', () => {
    const conversation = {
      contact: {
        id: 'c1',
        presence_status: 'offline',
        last_seen_at: new Date(Date.now() - 15 * 60_000).toISOString(),
      },
    } as unknown as Conversation;
    render(<ContactHeaderSection contact={baseContact} enrichedData={baseEnriched} conversation={conversation} />);
    expect(screen.getByTestId('contact-presence')).toHaveTextContent(/Visto por último há/);
  });
});
