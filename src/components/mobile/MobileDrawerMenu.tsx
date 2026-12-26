import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { X, Search, Moon, Sun, LogOut, ChevronRight, Clock } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTheme } from '@/hooks/ui/useTheme';
import { IconButton } from '@/components/ui/icon-button';
import {
  primaryNav,
  automationNav,
  salesNav,
  connectionsNav,
  analyticsNav,
  systemNav,
  inDevelopmentNav,
  advancedNav,
} from '@/components/layout/sidebarNavConfig';
import { useUserRole } from '@/hooks/system/useUserRole';
import { NavigationService } from '@/services/navigation.service';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { safeGetJSON, safeSetJSON } from '@/lib/safeStorage';

interface MobileDrawerMenuProps {
  isOpen: boolean;
  onClose: () => void;
  currentView: string;
  onViewChange: (view: string) => void;
  agentName?: string;
  agentAvatar?: string;
  agentStatus?: 'online' | 'away' | 'offline';
  onLogout?: () => void;
}

// Deduplicated list for search and recents
const allItems = (() => {
  const seen = new Set<string>();
  return [
    ...primaryNav,
    ...salesNav,
    ...automationNav,
    ...analyticsNav,
    ...connectionsNav,
    ...systemNav,
    ...inDevelopmentNav,
    ...advancedNav,
  ]
    .filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
})();

const sections = [
  { title: 'Principal', items: primaryNav },
  { title: 'Vendas & CRM', items: salesNav },
  { title: 'Automação & IA', items: automationNav },
  { title: 'Analytics', items: analyticsNav },
  { title: 'Conexões', items: connectionsNav },
  { title: 'Sistema', items: systemNav },
  { title: 'Em Desenvolvimento', items: inDevelopmentNav },
  { title: 'Avançado', items: advancedNav },
];

const RECENTS_KEY = 'mobile-drawer-recents';
const MAX_RECENTS = 5;

function getRecents(): string[] {
  const parsed = safeGetJSON<string[]>(RECENTS_KEY, []);
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
}
function saveRecent(id: string) {
  const recents = getRecents().filter(r => r !== id);
  recents.unshift(id);
  safeSetJSON(RECENTS_KEY, recents.slice(0, MAX_RECENTS));
}

const listItemVariants = {
  hidden: { opacity: 0, x: -8 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { delay: i * 0.02, duration: 0.2, ease: 'easeOut' as const },
  }),
};

export function MobileDrawerMenu({
  isOpen,
  onClose,
  currentView,
  onViewChange,
  agentName,
  agentAvatar,
  agentStatus = 'online',
  onLogout,
}: MobileDrawerMenuProps) {
  const [search, setSearch] = useState('');
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const { roles, permissions } = useUserRole();
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const initials = agentName
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2) || 'U';

  const filteredSections = useMemo(() => {
    const authorizedSections = sections.map((s) => ({
      ...s,
      items: NavigationService.filterNavItems(s.items, roles, permissions),
    }));
    if (!search.trim()) return authorizedSections.filter((s) => s.items.length > 0);
    return authorizedSections
      .map((s) => ({
        ...s,
        items: s.items.filter((i) =>
          i.label.toLowerCase().includes(search.toLowerCase())
        ),
      }))
      .filter((s) => s.items.length > 0);
  }, [search, roles, permissions]);

  const recentIds = isOpen ? getRecents() : [];
  const recentItems = recentIds
    .map(id => allItems.find(i => i.id === id))
    .filter(Boolean)
    .filter((i) => NavigationService.canAccess(i!.id, roles, permissions)) as typeof allItems;

  const handleNav = (id: string) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(5);
    saveRecent(id);
    onViewChange(id);
    onClose();
    setSearch('');
  };

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AnimatePresence>
        {isOpen && (
          <DialogPrimitive.Portal forceMount>
          {/* Backdrop */}
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[100] bg-background/60 backdrop-blur-sm"
            />
          </DialogPrimitive.Overlay>

          {/* Drawer */}
          <DialogPrimitive.Content
            asChild
            forceMount
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              previousFocusRef.current?.focus();
            }}
          >
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            drag="x"
            dragConstraints={{ left: -320, right: 0 }}
            dragElastic={0.08}
            onDragEnd={(_e, info) => {
              if (info.offset.x < -60 || info.velocity.x < -300) {
                onClose();
              }
            }}
            className="fixed top-0 left-0 z-[101] h-full w-[80%] max-w-[300px] bg-card border-r border-border/40 shadow-2xl flex flex-col safe-area-top"
          >
            <DialogPrimitive.Title className="sr-only">Menu de navegação</DialogPrimitive.Title>
            {/* Header */}
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Avatar className="w-9 h-9 ring-2 ring-primary/20">
                    <AvatarImage src={agentAvatar} alt={agentName} />
                    <AvatarFallback className="bg-primary/15 text-[hsl(var(--primary-text))] text-xs font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-card',
                      agentStatus === 'online' && 'bg-[hsl(var(--online,142_71%_45%))]',
                      agentStatus === 'away' && 'bg-[hsl(var(--away,38_92%_50%))]',
                      agentStatus === 'offline' && 'bg-muted-foreground/50'
                    )}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-foreground leading-tight truncate">{agentName || 'Usuário'}</p>
                  <p className="text-2xs text-muted-foreground">
                    {agentStatus === 'online' ? '● Online' : agentStatus === 'away' ? '● Ausente' : '● Offline'}
                  </p>
                </div>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="Fechar menu"
                className="rounded-xl"
                // TooltipContent passou a usar Portal (fix de tooltip cortado
                // na lista de conversas) e monta no body com z-50 — abaixo do
                // z-[101] deste drawer, então o tooltip ficava atrás dele e
                // invisível ao passar o mouse/Tab no X (achado na auditoria
                // de 5 agentes, 2026-09-26, 5a rodada). O aria-label já
                // identifica o botão pra leitor de tela; não precisa de
                // tooltip visual aqui.
                showTooltip={false}
              >
                <X className="w-5 h-5" />
              </IconButton>
            </div>

            {/* Search */}
            <div className="px-4 pb-2 pt-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input aria-label="Buscar seção"
                  placeholder="Buscar seção..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 rounded-xl bg-muted/50 border-0 text-sm"
                />
              </div>
            </div>

            {/* Navigation */}
            <div className="flex-1 overflow-y-auto px-2 pb-4 overscroll-contain scroll-fade-y">
              {/* Recentes */}
              {!search.trim() && recentItems.length > 0 && (
                <div className="mb-2">
                  <p className="px-3 py-1.5 text-3xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Recentes
                  </p>
                  {recentItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;
                    return (
                      <button
                        key={`recent-${item.id}`}
                        onClick={() => handleNav(item.id)}
                        className={cn(
                          'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm transition-colors touch-manipulation',
                          'active:scale-[0.98]',
                          isActive ? 'bg-primary/10 text-primary font-medium' : 'text-foreground/80 active:bg-muted/80'
                        )}
                      >
                        <Icon className={cn('w-[18px] h-[18px] shrink-0', isActive ? 'text-primary' : 'text-muted-foreground')} />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {filteredSections.map((section, sectionIdx) => (
                <div key={section.title} className="mb-2">
                  <p className="px-3 py-1.5 text-3xs font-bold uppercase tracking-wider text-muted-foreground">
                    {section.title}
                  </p>
                  {section.items.map((item, itemIdx) => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;
                    const globalIdx = sectionIdx * 10 + itemIdx;
                    return (
                      <motion.button
                        key={item.id}
                        custom={globalIdx}
                        variants={listItemVariants}
                        initial="hidden"
                        animate="visible"
                        onClick={() => handleNav(item.id)}
                        className={cn(
                          'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm transition-colors touch-manipulation',
                          'active:scale-[0.98] active:transition-transform',
                          isActive
                            ? 'bg-primary/10 text-primary font-medium'
                            : 'text-foreground/80 active:bg-muted/80'
                        )}
                      >
                        <Icon className={cn('w-[18px] h-[18px] shrink-0', isActive ? 'text-primary' : 'text-muted-foreground')} />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                        {isActive && <ChevronRight className="w-4 h-4 text-primary/50 shrink-0" />}
                      </motion.button>
                    );
                  })}
                </div>
              ))}

              {filteredSections.length === 0 && (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm text-muted-foreground">Nenhum resultado encontrado</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border px-3 py-2.5 flex items-center gap-2 shrink-0 safe-area-bottom">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="flex-1 h-10 rounded-xl gap-2 text-sm touch-manipulation active:scale-[0.98]"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {isDark ? 'Claro' : 'Escuro'}
              </Button>
              {onLogout && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLogout}
                  aria-label="Sair da conta"
                  className="h-10 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 touch-manipulation active:scale-[0.98]"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              )}
            </div>
          </motion.div>
          </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
