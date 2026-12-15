import {
  Phone, PhoneCall, Headphones, Mail, ArrowLeftRight, Video, UserPlus,
  Archive, Ban, Briefcase, MoreHorizontal, ChevronsDownUp, RefreshCw,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useSyncToCRM } from '@/hooks/integrations/useSyncToCRM';
import type { Conversation } from '@/types/chat';
import { RealtimeCollaboration } from '../RealtimeCollaboration';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { dispatchStartCall } from '@/lib/calls/events';
import { useFeatureFlag } from '@/hooks/system/useFeatureFlag';
import { useContactUnreadEmails } from '@/hooks/gmail/useContactUnreadEmails';
import { canArchiveConversation } from '@/hooks/inbox/conversationArchive';

interface ContactActionButtonsProps {
  contact: { id: string; name: string; phone: string; email?: string; avatar?: string | null };
  conversation?: Conversation;
  hasExpandedSections?: boolean;
  onCollapseAll?: () => void;
  onQuickAction?: (action: string) => void;
  onStartCall: (type: 'whatsapp' | 'voip') => void;
  /** Estado de bloqueio do banco (`contacts.blocked_at`), vindo do painel. */
  isContactBlocked?: boolean;
}

function CrmSyncMenuItem({ conversation }: { conversation: Conversation }) {
  const { syncConversationAsync, isSyncing, isConfigured } = useSyncToCRM();
  // Sem CRM configurado o item não some sem explicação: fica desabilitado com o motivo.
  if (!isConfigured) {
    return (
      <DropdownMenuItem disabled className="gap-2 text-xs">
        <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />CRM não configurado
      </DropdownMenuItem>
    );
  }

  const handleCrmSync = async () => {
    try {
      const result = await syncConversationAsync({
        contactId: conversation.contact.id,
      });
      if (result?.synced) {
        toast.success('Sincronizado com o CRM!', {
          description: result.new_relationship_score ? `Score atualizado: ${result.new_relationship_score}` : undefined,
        });
      } else if (result?.reason === 'duplicate') {
        toast.info('Já sincronizado', { description: 'Esta conversa já foi enviada ao CRM.' });
      } else if (result?.reason === 'contact_not_found') {
        toast.warning('Contato não encontrado no CRM');
      }
    } catch {
      toast.error('Erro ao sincronizar com CRM');
    }
  };

  return (
    <DropdownMenuItem onClick={handleCrmSync} disabled={isSyncing} className="gap-2 text-xs">
      <RefreshCw className={cn('w-3.5 h-3.5 text-primary', isSyncing && 'animate-spin')} />Sincronizar CRM
    </DropdownMenuItem>
  );
}

type TileProps = React.ComponentPropsWithoutRef<'button'> & {
  icon: React.ReactNode; label: string; testId?: string; hoverColorClass?: string;
  /** U04 — contagem no canto do tile (selo de e-mails não lidos); 0/ausente = sem selo. */
  badgeCount?: number;
};

/** Acima de 99 o selo vira `99+` (mesma regra do selo da sidebar — D01). */
function textoDoSelo(count: number): string {
  return count > 99 ? '99+' : String(count);
}

const Tile = React.forwardRef<HTMLButtonElement, TileProps>(function Tile(
  // `title` é consumido pelo Radix Tooltip e nunca vai para o DOM: evita o tooltip
  // nativo duplicado e mantém o texto contextual (ex.: “Sem e-mail” quando disabled).
  { icon, label, testId, hoverColorClass = 'hover:text-primary', className, title: tooltipLabel, disabled, badgeCount, ...rest }, ref,
) {
  const tooltipText = tooltipLabel ?? label;
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      data-testid={testId ?? 'contact-action-tile'}
      disabled={disabled}
      {...rest}
      className={cn(
        'relative h-10 w-10 rounded-lg flex items-center justify-center text-muted-foreground',
        'hover:bg-muted/50 transition-colors disabled:opacity-40 disabled:pointer-events-none',
        hoverColorClass,
        className,
      )}
    >
      {icon}
      {/* U04 — selo de e-mails não lidos do contato (D02/D03). Mesmos tokens do
          selo da sidebar (`bg-primary`/`text-primary-foreground`); `aria-hidden`
          porque o número já entra no nome acessível do botão. */}
      {badgeCount != null && badgeCount > 0 && (
        <span
          data-testid="contact-email-unread-badge"
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-2xs font-bold leading-none bg-primary text-primary-foreground"
        >
          {textoDoSelo(badgeCount)}
        </span>
      )}
    </button>
  );

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          {disabled ? (
            // <button disabled> nunca recebe foco nem dispara hover — sem este
            // wrapper focável, o tooltip nunca aparecia no estado desabilitado
            // (achado na auditoria de 5 agentes, 2026-09-26, rodada 4).
            // role/aria-disabled/aria-label: acessibilidade WCAG 4.1.2 para
            // leitores de tela (achado na auditoria de 5 agentes, 27/09).
            <span tabIndex={0} role="button" aria-disabled="true" aria-label={label} className="inline-flex cursor-not-allowed">{button}</span>
          ) : button}
        </TooltipTrigger>
        <TooltipContent>{tooltipText}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
});

export function ContactActionButtons({
  contact, conversation, hasExpandedSections, onCollapseAll, onQuickAction, onStartCall,
  isContactBlocked = false,
}: ContactActionButtonsProps) {
  const videoCallEnabled = useFeatureFlag('video_call', false);
  // U04 — e-mails recebidos e ainda não lidos do contato (hook U02, D02/D03). O
  // número vira selo no ícone de E-mail e entra no nome acessível do botão. Só
  // consulta quando há e-mail cadastrado: sem e-mail o tile fica desabilitado e
  // não há conversa para abrir; o hook recebe null e fica ocioso.
  const { count: unreadEmails } = useContactUnreadEmails(contact.email ? contact.id : null);
  // Sem e-mail cadastrado o tile fica desabilitado: não mostra selo nem muda o nome acessível.
  const emailUnread = contact.email ? unreadEmails : 0;
  const emailLabel = emailUnread > 0 ? `E-mail, ${emailUnread} não lidos` : 'E-mail';
  const handleTransfer = () => {
    window.dispatchEvent(new CustomEvent('open-transfer-dialog', { detail: { contactId: contact.id } }));
  };

  return (
    <div className="grid grid-cols-6 gap-2 justify-items-center mt-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Tile icon={<Phone className="w-[18px] h-[18px]" />} label="Ligar" title="Opções de chamada" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="min-w-[160px]">
            <DropdownMenuItem onClick={() => {
              onStartCall('whatsapp');
              // T29: caminho unificado (o consumidor unico decide o que fazer).
              // C02: o avatar vai junto para o cartao da chamada mostrar a foto.
              dispatchStartCall({ channel: 'whatsapp', phone: contact.phone, contactId: contact.id, name: contact.name, avatar: contact.avatar || undefined, source: 'inbox' });
            }} className="gap-2 text-xs">
              <PhoneCall className="w-3.5 h-3.5 text-success" />Ligar via WhatsApp
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => {
              onStartCall('voip');
              // T29: o caminho unificado substitui o evento legado por window.
              dispatchStartCall({ channel: 'voip', phone: contact.phone, contactId: contact.id, name: contact.name, avatar: contact.avatar || undefined, source: 'inbox' });
            }} className="gap-2 text-xs">
              <Headphones className="w-3.5 h-3.5 text-info" />Ligar via Telefone
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {videoCallEnabled && (
          <Tile
            icon={<Video className="w-[18px] h-[18px]" />}
            label="Vídeo"
            title="Videochamada"
            onClick={() => toast.info('Em breve', { description: 'Videochamada estará disponível em breve.' })}
          />
        )}

        <Tile
          icon={<Mail className="w-[18px] h-[18px]" />}
          label={emailLabel}
          title={contact.email ? 'Abrir e-mail' : 'Sem e-mail'}
          disabled={!contact.email}
          badgeCount={emailUnread}
          onClick={() => { if (contact.email) navigateToView('email-chat', { emailContact: contact.id, emailTo: contact.email }); }}
        />

        <Tile
          icon={<ArrowLeftRight className="w-[18px] h-[18px]" />}
          label="Transferir"
          title="Transferir conversa"
          onClick={handleTransfer}
          // --success (160 70% 42%) sobre bg-inbox-panel branco dá 2.60:1 —
          // abaixo do mínimo WCAG 1.4.11 (3:1) para ícones. L reduzido pra
          // 35% (mesmo tom/saturação) só neste hover, sem tocar o token
          // global (achado na auditoria de 5 agentes, 2026-09-26, rodada 4).
          // group-hover: → hover: direto: group-hover num elemento sem ancestral
          // com .group nunca dispara — CSS descendant combinator (27/09, rodada 5).
          hoverColorClass="hover:text-[hsl(160_70%_35%)]"
        />

        <Popover>
          <PopoverTrigger asChild>
            <Tile icon={<UserPlus className="w-[18px] h-[18px]" />} label="Adicionar participante" title="Adicionar participante" />
          </PopoverTrigger>
          <PopoverContent align="center" className="w-80">
            <RealtimeCollaboration contactId={contact.id} />
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Tile icon={<MoreHorizontal className="w-[18px] h-[18px]" />} label="Mais" title="Mais ações" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="min-w-[160px]">
            <DropdownMenuItem onClick={() => onQuickAction?.('edit')} className="gap-2 text-xs">
              <Briefcase className="w-3.5 h-3.5 text-primary" />Editar Contato
            </DropdownMenuItem>
            {/* Decisão do dono (2026-11-13): conversa aguardando não é arquivada; já arquivada também não. */}
            {canArchiveConversation(conversation?.contact?.conversation_status) && (
              <DropdownMenuItem onClick={() => onQuickAction?.('archive')} className="gap-2 text-xs">
                <Archive className="w-3.5 h-3.5 text-muted-foreground" />Arquivar
              </DropdownMenuItem>
            )}
            {/* Um item só: o rótulo vem do estado de bloqueio no banco
                (contacts.blocked_at, via RPC set_contact_blocked), então o
                contato já bloqueado oferece Desbloquear em vez de repetir a ação. */}
            <DropdownMenuItem
              onClick={() => onQuickAction?.('block')}
              className={cn('gap-2 text-xs', isContactBlocked ? 'text-foreground' : 'text-destructive')}
            >
              <Ban className="w-3.5 h-3.5" />{isContactBlocked ? 'Desbloquear' : 'Bloquear'}
            </DropdownMenuItem>
            {conversation && <CrmSyncMenuItem conversation={conversation} />}
            {hasExpandedSections && onCollapseAll && (
              <DropdownMenuItem onClick={onCollapseAll} className="gap-2 text-xs">
                <ChevronsDownUp className="w-3.5 h-3.5 text-muted-foreground" />Recolher seções
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
    </div>
  );
}
