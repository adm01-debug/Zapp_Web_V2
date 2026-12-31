import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';

const f = vi.hoisted(() => ({
  checks: null as unknown,
  checksLoading: false,
  checkedId: undefined as string | undefined,
  settings: undefined as unknown,
  settingsError: null as Error | null,
  isAdmin: false,
  navigateToView: vi.fn(),
}));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'eu' } }) }));
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => ({ isAdmin: f.isAdmin, isSupervisor: false }) }));
vi.mock('@/hooks/system/useNavigationHistory', () => ({ navigateToView: f.navigateToView }));
vi.mock('@/hooks/integrations/useTalkXSettings', () => ({
  useTalkXSettings: () => ({ data: f.settings, isLoading: false, error: f.settingsError }),
}));
vi.mock('@/hooks/integrations/useTalkXLaunchChecks', () => ({
  useTalkXLaunchChecks: (id: string | undefined) => {
    f.checkedId = id;
    return { checks: id ? f.checks : null, blockers: [], isLoading: f.checksLoading };
  },
}));

import { TalkXHelpActions } from '../TalkXHelpActions';
import { HELP_QUICK_GUIDE_ID } from '../talkxHelpChecklist';
import { helpContactHref, helpContactProblem, parseHelpContact } from '../talkxHelpContacts';
import { loadTalkXHelpDocs } from '../talkxHelpIndex';

const campanha = (over: Partial<TalkXCampaign>) =>
  ({ id: 'c1', name: 'Natal', status: 'draft', owner: 'eu', created_by: 'eu', updated_at: '2026-12-01', ...over }) as TalkXCampaign;

const CODES = ['connection_ready', 'audience_not_empty', 'message_present', 'template_approved', 'schedule_reachable'];
const todosOk = () => CODES.map((code) => ({ code, severity: 'ok', step: 1, count: 0, message: `${code} ok` }));

function abrir(campaigns: TalkXCampaign[] = []) {
  const props = { onOpenArticle: vi.fn(), onOpenCampaign: vi.fn(), onOpenSettings: vi.fn() };
  render(<TalkXHelpActions campaigns={campaigns} {...props} />);
  return props;
}

beforeEach(() => {
  Object.assign(f, { checks: null, checksLoading: false, checkedId: undefined, settings: [], settingsError: null, isAdmin: false });
  f.navigateToView.mockReset();
});

describe('X191 — checklist antes de enviar', () => {
  it('sem rascunho próprio é só orientação: nenhum item aparece como pronto', () => {
    f.checks = todosOk();
    const { onOpenArticle } = abrir([campanha({ owner: 'outra' }), campanha({ id: 'c2', status: 'completed' })]);

    expect(f.checkedId).toBeUndefined();
    expect(screen.queryByText(': Pronto')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /público com contatos/i }));
    expect(onOpenArticle).toHaveBeenCalledWith('segmentacao-crm-360/segmentos');
  });

  it('confere o rascunho próprio mais recente e leva ao passo que falta', () => {
    f.checks = todosOk().map((c) =>
      c.code === 'template_approved' ? { ...c, severity: 'block', step: 2, message: 'Escolha um template aprovado.' } : c);
    const recente = campanha({ id: 'novo', name: 'Ano novo', updated_at: '2026-12-30' });
    const { onOpenCampaign } = abrir([campanha({}), recente]);

    expect(f.checkedId).toBe('novo');
    expect(screen.getByText('Rascunho: Ano novo')).toBeTruthy();
    expect(screen.getAllByText(': Pronto')).toHaveLength(4);
    const item = screen.getByRole('button', { name: /template aprovado: falta corrigir/i });
    expect(within(item).getByText('Escolha um template aprovado.')).toBeTruthy();
    fireEvent.click(item);
    expect(onOpenCampaign).toHaveBeenCalledWith(recente, 2);
  });

  it('servidor indisponível: avisa e não mostra nada como pronto', () => {
    abrir([campanha({})]);
    expect(screen.getByRole('status')).toHaveTextContent('Não foi possível conferir o rascunho agora.');
    expect(screen.queryByText(': Pronto')).toBeNull();
  });

  it('os artigos do checklist e o guia rápido existem no índice', async () => {
    const ids = new Set((await loadTalkXHelpDocs()).map((doc) => doc.id));
    const { onOpenArticle } = abrir();
    for (const item of screen.getAllByRole('button', { name: /saiba mais/i })) fireEvent.click(item);
    fireEvent.click(screen.getByRole('button', { name: /abrir guia rápido/i }));

    const abertos = onOpenArticle.mock.calls.map(([id]) => id as string);
    expect(abertos).toHaveLength(6);
    expect(abertos).toContain(HELP_QUICK_GUIDE_ID);
    expect(abertos.filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('X191 — falar com suporte e com especialista', () => {
  it('sem cadastro os botões ficam desabilitados com o motivo; só gestor vê o atalho', () => {
    abrir();
    expect(screen.getByRole('button', { name: 'Falar com suporte' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Falar com especialista' })).toBeDisabled();
    expect(screen.getAllByText('Contato ainda não cadastrado.')).toHaveLength(2);
    expect(screen.queryByText(/cadastrar contatos/i)).toBeNull();
  });

  it('gestor abre as Configurações pelo atalho', () => {
    f.isAdmin = true;
    const { onOpenSettings } = abrir();
    fireEvent.click(screen.getByRole('button', { name: /cadastrar contatos/i }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('falha de leitura não é anunciada como contato não cadastrado', () => {
    f.settings = undefined;
    f.settingsError = new Error('rede');
    f.isAdmin = true;
    abrir();
    expect(screen.getAllByText('Não foi possível carregar o contato agora.')).toHaveLength(2);
    expect(screen.queryByText(/cadastrar contatos/i)).toBeNull();
  });

  it('WhatsApp abre em nova aba com o horário; chat interno abre dentro do sistema', () => {
    f.settings = [
      { key: 'support_contact', value: { canal: 'whatsapp', destino: '+55 (11) 91234-5678', horario: 'Seg a sex, 8h às 18h' } },
      { key: 'specialist_contact', value: { canal: 'chat_interno', destino: 'Ana' } },
    ];
    abrir();
    const suporte = screen.getByRole('link', { name: 'Falar com suporte' });
    expect(suporte).toHaveAttribute('href', 'https://wa.me/5511912345678');
    expect(suporte).toHaveAttribute('target', '_blank');
    expect(screen.getByText('WhatsApp · Seg a sex, 8h às 18h')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Falar com especialista' }));
    expect(f.navigateToView).toHaveBeenCalledWith('team-chat');
    expect(screen.getByText('Chat interno: procure por Ana')).toBeTruthy();
  });

  it('valor vazio ou inválido do banco nunca vira link', () => {
    for (const raw of [null, {}, [], 'x', { canal: 'site', destino: 'javascript:alert(1)' },
      { canal: 'whatsapp', destino: '1234' }, { canal: 'email', destino: 'a@b.com?bcc=c@d.com' }]) {
      expect(parseHelpContact(raw)).toBeNull();
    }
    expect(helpContactProblem('whatsapp', '11 91234-5678')).toMatch(/código do país/);
    expect(helpContactHref({ canal: 'email', destino: 'a@b.com', horario: '' })).toBe('mailto:a@b.com');
  });
});
