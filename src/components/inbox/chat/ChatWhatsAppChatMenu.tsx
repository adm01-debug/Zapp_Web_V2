import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { BellOff, BellRing, Loader2, Pin, PinOff } from 'lucide-react';
import {
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { useEvolutionApiCore } from '@/hooks/evolution/useEvolutionApiCore';
import { useEvolutionMessaging } from '@/hooks/evolution/useEvolutionMessaging';

/**
 * GO-10: fixar e silenciar a conversa no aparelho (Evolution GO).
 *
 * Existe porque as quatro ações voltaram a ter tratador no roteador: `pin-chat`,
 * `unpin-chat`, `mute-chat` e `unmute-chat` são traduzidas para `/chat/pin`,
 * `/chat/unpin`, `/chat/mute` e `/chat/unmute` (`_shared/evolution-go-routes.ts`).
 * Na Evolution v2 o provedor não tem esses endpoints e a edge responde
 * `notSupported` — o menu fica visível e o clique devolve o motivo, em vez de
 * sumir sem explicação.
 */
interface ChatWhatsAppChatMenuProps {
  /** Instância Evolution dona da conversa. */
  instanceName: string;
  /** Telefone do contato; sem domínio o componente completa com @s.whatsapp.net. */
  phone: string;
}

function toChatJid(phone: string): string {
  if (phone.includes('@')) return phone;
  return `${phone.replace(/\D/g, '')}@s.whatsapp.net`;
}

export function ChatWhatsAppChatMenu({ instanceName, phone }: ChatWhatsAppChatMenuProps) {
  const core = useEvolutionApiCore();
  const messaging = useEvolutionMessaging(core.callApi, core.withToast);
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(async (action: string, fn: () => Promise<unknown>) => {
    setBusy(action);
    try {
      const data = await fn() as { notSupported?: boolean } | null | undefined;
      if (data?.notSupported) {
        toast.error('Indisponível nesta conexão: fixar/silenciar é exclusivo da Evolution GO.');
      }
    } catch {
      // `callApi` já mostra o erro pelo `withToast`; nada a repetir aqui.
    } finally {
      setBusy(null);
    }
  }, []);

  const chat = toChatJid(phone);

  const item = (action: string, icon: React.ReactNode, label: string, handler: () => Promise<unknown>) => (
    <DropdownMenuItem key={action} disabled={busy !== null} onClick={() => void run(action, handler)}>
      {busy === action ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <span className="mr-2">{icon}</span>}
      {label}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><Pin className="w-4 h-4 mr-2" />No WhatsApp</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        {item('pin', <Pin className="w-4 h-4" />, 'Fixar conversa', () => messaging.pinChat(instanceName, chat))}
        {item('unpin', <PinOff className="w-4 h-4" />, 'Desafixar conversa', () => messaging.unpinChat(instanceName, chat))}
        {item('mute', <BellOff className="w-4 h-4" />, 'Silenciar por 8 horas', () => messaging.muteChat(instanceName, chat, 8 * 3600))}
        {item('unmute', <BellRing className="w-4 h-4" />, 'Reativar notificações', () => messaging.unmuteChat(instanceName, chat))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}