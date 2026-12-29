import type { AppRole } from './role.service';
import type { LucideIcon } from 'lucide-react';
import { 
  MessageSquare, MessagesSquare, Mail, User, BarChart3, Kanban, Sparkles, Settings,
  Building2, Wallet, Package, LayoutDashboard, CalendarClock, UsersRound,
  Bot, RefreshCw, Workflow, Brain, TrendingDown, Tags, FileText,
  FileBarChart, AlertTriangle, HeartPulse, Gauge, Target, Trophy,
  Link2, Plug, Inbox, PhoneCall, Activity, Calendar,
  Phone, Shield, ShieldCheck, UserCog, Palette, BookOpen, Lock,
  ScrollText, Mic, Compass, Cpu, BarChartHorizontal, BrainCircuit,
  Webhook, HardDrive, FlaskConical, ListChecks, Send, SearchCheck,
} from 'lucide-react';

export interface NavItem {
  id: string;
  icon: LucideIcon;
  label: string;
  roles?: AppRole[];
  /**
   * Permissao NOMEADA exigida pela entrada (ex.: 'multiplix.dispatch.create').
   * Quando presente, ela e o gate — `roles` nao e consultado. Quem resolve o
   * valor e o dono do usuario logado (ver useUserRole: RPC user_has_permission,
   * SECURITY DEFINER, mesmo caminho do ProtectedRoute).
   */
  permission?: string;
  /** 'full' = view manages its own layout (no ViewContainer scroll wrapper) */
  layout?: 'full' | 'scroll';
  /** Atalho global Alt+letra (ver useNavShortcuts) */
  shortcut?: string;
  /**
   * Selo textual da entrada (F71: 'NOVO' no Multiplix). Vai ao lado do rotulo.
   * Nao e um gate proprio: quem nao tem a permissao da entrada nao ve a entrada
   * nem o selo — por isso `filterNavItems` nao precisa conhece-lo.
   */
  pill?: string;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

// Grupos visiveis apenas para staff (supervisor/admin). Usado por filterNavItems
// para negar por padrao qualquer id nao mapeado (nunca autorizar por omissao).
const STAFF_ROLES: AppRole[] = ['admin', 'supervisor'];
const ADMIN_ONLY: AppRole[] = ['admin'];

// F25 (Bloco B): o Multiplix nao e mais gated por papel — a entrada exige a
// permissao nomeada abaixo (multi-admin/multi-supervisor/agent que a receberem).
const MULTIPLIX_DISPATCH_CREATE = 'multiplix.dispatch.create';

export class NavigationService {
  static getPrimaryNav(): NavItem[] {
    return [
      { id: 'inbox', icon: MessageSquare, label: 'Chat', layout: 'full', shortcut: 'Alt+C' },
      { id: 'team-chat', icon: MessagesSquare, label: 'Teams', layout: 'full', shortcut: 'Alt+M' },
      { id: 'email-chat', icon: Mail, label: 'Email', layout: 'full', shortcut: 'Alt+L' },
      { id: 'contacts', icon: User, label: 'Contatos', shortcut: 'Alt+O' },
      { id: 'multiplix', icon: Send, label: 'Multiplix', permission: MULTIPLIX_DISPATCH_CREATE, pill: 'NOVO' },
      { id: 'catalog', icon: Package, label: 'Catálogo', shortcut: 'Alt+A' },
      { id: 'tasks', icon: ListChecks, label: 'Tarefas', layout: 'full', shortcut: 'Alt+K' },
      { id: 'achievements', icon: Trophy, label: 'Conquistas', shortcut: 'Alt+Q' },
      { id: 'dashboard', icon: BarChart3, label: 'Dashboard', shortcut: 'Alt+R' },
    ];
  }

  static getGroups(): NavGroup[] {
    return [
      {
        label: 'Vendas & CRM',
        icon: Kanban,
        items: [
          { id: 'crm360', icon: Building2, label: 'CRM 360°', roles: ADMIN_ONLY },
          { id: 'wallet', icon: Wallet, label: 'Carteira', roles: STAFF_ROLES },
{ id: 'queues', icon: LayoutDashboard, label: 'Filas', roles: STAFF_ROLES },
          { id: 'schedule', icon: CalendarClock, label: 'Agendamentos', roles: STAFF_ROLES },
          { id: 'groups', icon: UsersRound, label: 'Grupos', roles: STAFF_ROLES },
        ],
      },
      {
        label: 'Automação & IA',
        icon: Bot,
        items: [
          { id: 'talkx', icon: Sparkles, label: 'Campanhas', roles: STAFF_ROLES },
          { id: 'chatbot', icon: Bot, label: 'Chatbot', roles: STAFF_ROLES },
          { id: 'automations', icon: RefreshCw, label: 'Automações', roles: STAFF_ROLES },
          { id: 'wa-flows', icon: Workflow, label: 'WhatsApp Flows', roles: STAFF_ROLES },
          { id: 'knowledge', icon: Brain, label: 'Base de Conhecimento', roles: STAFF_ROLES },
          { id: 'churn', icon: TrendingDown, label: 'Previsão Churn', roles: STAFF_ROLES },
          { id: 'ticket-classifier', icon: Tags, label: 'Classificador IA', roles: STAFF_ROLES },
          { id: 'wa-templates', icon: FileText, label: 'Templates WA', roles: STAFF_ROLES },
        ],
      },
      {
        label: 'Analytics',
        icon: BarChart3,
        items: [
          { id: 'reports', icon: FileBarChart, label: 'Relatórios', roles: STAFF_ROLES },
          { id: 'warroom', icon: AlertTriangle, label: 'War Room', roles: STAFF_ROLES },
          { id: 'sentiment', icon: HeartPulse, label: 'Sentimento', roles: STAFF_ROLES },
          { id: 'nps', icon: Gauge, label: 'NPS', roles: STAFF_ROLES },
          { id: 'sla', icon: Target, label: 'SLA', roles: STAFF_ROLES },
        ],
      },
      {
        label: 'Conexões',
        icon: Plug,
        items: [
          { id: 'connections', icon: Link2, label: 'Conexões', roles: STAFF_ROLES },
          { id: 'integrations', icon: Plug, label: 'Integrações', roles: STAFF_ROLES },
          { id: 'omni-inbox', icon: Inbox, label: 'Omnichannel', layout: 'full', roles: STAFF_ROLES },
          { id: 'gmail', icon: Mail, label: 'Gmail', roles: STAFF_ROLES },
          { id: 'omnichannel', icon: Plug, label: 'Canais Omnichannel', roles: STAFF_ROLES },
        ],
      },
      {
        label: 'Sistema',
        icon: Lock,
        items: [
          { id: 'agents', icon: Phone, label: 'Equipe', roles: STAFF_ROLES },
          { id: 'security', icon: Shield, label: 'Segurança', roles: STAFF_ROLES },
          { id: 'privacy', icon: ShieldCheck, label: 'LGPD', roles: STAFF_ROLES },
          // Ferramentas do supervisor (Fila, Copiloto, Sala de Crise, Playbooks e
          // Treinamento) ficavam presas dentro de `admin`, que e ADMIN_ONLY — o
          // publico a que se destinam nao alcancava. `supervisao` e STAFF
          // (supervisor e admin); `admin` fica com Usuarios e Auditoria.
          { id: 'supervisao', icon: ShieldCheck, label: 'Supervisão', roles: STAFF_ROLES },
          // Numeros que o banco ja calculava sem tela: `ops_metrics` e `get_send_metrics`
          // (espera por fila, volume por conexao, saude do envio). As duas RPCs exigem
          // admin/supervisor — o item usa o mesmo filtro (STAFF_ROLES).
          { id: 'operacao', icon: Activity, label: 'Operação', roles: STAFF_ROLES },
          { id: 'admin', icon: UserCog, label: 'Admin', roles: ADMIN_ONLY },
          // HZ1-06: números da busca global. A RPC que alimenta a tela nega quem
          // não é admin/supervisor — o item usa o mesmo filtro (STAFF_ROLES).
          // CV-143: serie diaria do copiloto RADAR. A RPC de recalculo exige
          // admin/supervisor; o item usa o mesmo filtro (STAFF_ROLES).
          { id: 'copilot-retention', icon: BarChart3, label: 'Retenção Copiloto', roles: STAFF_ROLES },
          { id: 'search-insights', icon: SearchCheck, label: 'Insights de Busca', roles: STAFF_ROLES },
          { id: 'themes', icon: Palette, label: 'Skins', roles: STAFF_ROLES },
          { id: 'docs', icon: BookOpen, label: 'Documentação', roles: STAFF_ROLES },
          { id: 'settings', icon: Settings, label: 'Configurações' }, // sem roles: SettingsView.tsx já filtra as 12 abas de sistema por isStaff; agente precisa das 4 pessoais
        ],
      },
      {
        // Facades: telas com UI completa mas sem integração real por trás ainda.
        // Mantidas fora dos grupos principais para não confundir o usuário comum;
        // continuam pesquisáveis (Ctrl+K) e acessíveis para quem procurar.
        label: 'Em Desenvolvimento',
        icon: FlaskConical,
        items: [
          { id: 'meta-capi', icon: Activity, label: 'Meta CAPI', roles: STAFF_ROLES },
          { id: 'google-calendar', icon: Calendar, label: 'Calendário', roles: STAFF_ROLES },
        ],
      },
    ];
  }

  /**
   * Rotas fora do menu que continuam existindo (Onda 0-T, D1=(b)): a Telefonia
   * VoIP foi escondida do menu, mas `?view=voip`, o atalho de chamada e o E2E
   * seguem abrindo a tela — o código fica guardado para religar com outra central.
   * Não entra em `getPrimaryNav()`/`getGroups()`/`getAdvancedNav()`: menu,
   * busca de módulos e atalhos só enxergam o que é oferecido ao usuário.
   */
  static getHiddenNav(): NavItem[] {
    return [
      { id: 'voip', icon: PhoneCall, label: 'Telefonia', shortcut: 'Alt+T' },
    ];
  }

  static getAdvancedNav(): NavItem[] {
    return [
      { id: 'audit-logs', icon: ScrollText, label: 'Auditoria', roles: ADMIN_ONLY },
      { id: 'transcriptions', icon: Mic, label: 'Transcrições', roles: ADMIN_ONLY },
      { id: 'diagnostics', icon: Compass, label: 'Diagnóstico', roles: ADMIN_ONLY },
      { id: 'performance', icon: Cpu, label: 'Performance', roles: ADMIN_ONLY },
      { id: 'telemetry', icon: BarChartHorizontal, label: 'Telemetria BD', roles: ADMIN_ONLY },
      { id: 'ai-usage', icon: BrainCircuit, label: 'Consumo IA', roles: ADMIN_ONLY },
      { id: 'gmail-webhook', icon: Webhook, label: 'Gmail Webhook', roles: ADMIN_ONLY },
      { id: 'media-migration', icon: HardDrive, label: 'Migração Mídia', roles: ADMIN_ONLY },
      { id: 'evolution-monitor', icon: Activity, label: 'Monitor Evolution', roles: ADMIN_ONLY },
    ];
  }

  static filterNavItems(items: NavItem[], userRoles: AppRole[], userPermissions: string[] = []): NavItem[] {
    return items.filter(item => {
      if (item.permission && !userPermissions.includes(item.permission)) return false;
      if (item.roles && !item.roles.some(role => userRoles.includes(role))) return false;
      return true;
    });
  }

  /**
   * Permissoes nomeadas exigidas pelos itens de navegacao — derivadas do proprio
   * metadata (nenhuma lista hardcoded). O dono do usuario logado usa isso para
   * resolver, no maximo uma vez por sessao, quais dessas permissoes ele possui.
   */
  static getRequiredPermissions(): string[] {
    const all = [
      ...this.getPrimaryNav(),
      ...this.getGroups().flatMap(g => g.items),
      ...this.getAdvancedNav(),
    ];
    return [...new Set(all.map(item => item.permission).filter((p): p is string => Boolean(p)))];
  }

  /**
   * Autorização por id de view — usada pelo ViewRouter para bloquear acesso
   * direto via ?view= mesmo quando o item está escondido do menu.
   * Id desconhecido = negado (nunca autoriza por omissão). Item com `permission`
   * exige a permissao nomeada; item com `roles` exige o papel; sem nenhum, libera.
   */
  static canAccess(viewId: string, userRoles: AppRole[], userPermissions: string[] = []): boolean {
    const all = [
      ...this.getPrimaryNav(),
      ...this.getGroups().flatMap(g => g.items),
      ...this.getAdvancedNav(),
      ...this.getHiddenNav(),
    ];
    const item = all.find(i => i.id === viewId);
    if (!item) return false;
    if (item.permission) return userPermissions.includes(item.permission);
    if (!item.roles) return true;
    return item.roles.some(role => userRoles.includes(role));
  }

  static getViewLabel(viewId: string): string {
    const all = [
      ...this.getPrimaryNav(),
      ...this.getGroups().flatMap(g => g.items),
      ...this.getAdvancedNav(),
      ...this.getHiddenNav(),
    ];
    return all.find(item => item.id === viewId)?.label ?? viewId;
  }
}
