import React, { useState, useCallback } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseHelpers';

interface TalkXRecipientRowActionsProps {
  recipient: {
    id: string;
    campaign_id: string;
    contact_id: string;
    can_retry?: boolean | null;
    status: string;
    contacts?: { name?: string | null; phone?: string | null } | null;
    manual_retry_count?: number | null;
  };
  onActionDone?: () => void;
}

function canRetry(recipient: { can_retry?: boolean | null; status: string; manual_retry_count?: number | null }): boolean {
  if (typeof recipient.can_retry === 'boolean') return recipient.can_retry;
  return (recipient.status === 'failed' || recipient.status === 'skipped')
    && (recipient.manual_retry_count ?? 0) < 3;
}

function rpcMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

function retryRefusalMessage(msg: string): string | null {
  if (msg.includes('talkx_retry_recipient_suppressed')) return 'Contato bloqueado — reenvio não permitido.';
  if (msg.includes('talkx_retry_limit_reached')) return 'Limite de 3 reenvios manuais atingido.';
  if (msg.includes('talkx_retry_recipient_not_terminal')) return 'Só destinatários com falha ou pulados podem ser reenviados.';
  if (msg.includes('talkx_retry_recipient_ineligible')) return 'Contato inelegível para reenvio.';
  if (msg.includes('talkx_retry_recipient_not_found')) return 'Destinatário não encontrado nesta campanha.';
  if (msg.includes('talkx_campaign_not_retryable')) return 'Campanha não permite reenvio neste estado.';
  return null;
}

function retryDataRefusal(data: unknown): string | null {
  if (typeof data === 'object' && data !== null) {
    const d = data as Record<string, unknown>;
    if (d.ok === false || d.success === false) {
      const reason = typeof d.reason === 'string' ? d.reason : typeof d.error === 'string' ? d.error : '';
      return retryRefusalMessage(reason) ?? 'Reenvio recusado pelo servidor.';
    }
  }
  return null;
}

export function TalkXRecipientRowActions({ recipient, onActionDone }: TalkXRecipientRowActionsProps) {
  const [blocking, setBlocking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryOpen, setRetryOpen] = useState(false);

  const contactLabel = recipient.contacts?.name
    ?? recipient.contacts?.phone
    ?? 'este contato';

  const handleOpenChat = useCallback(() => {
    const contactId = recipient.contact_id;
    if (!contactId) return;
    const appWindow = window as Window & { __pendingOpenContactId?: string };
    appWindow.__pendingOpenContactId = contactId;
    window.dispatchEvent(new CustomEvent('open-contact-chat', { detail: { contactId } }));
  }, [recipient.contact_id]);

  const doRetry = useCallback(async () => {
    setRetrying(true);
    try {
      const { data, error } = await supabase.rpc('retry_talkx_recipients', {
        p_campaign_id: recipient.campaign_id,
        p_recipient_ids: [recipient.id],
      });
      if (error) throw error;
      const refusal = retryDataRefusal(data);
      if (refusal) {
        toast.warning(refusal);
        return;
      }
      toast.success('Destinatário reenviado.');
      onActionDone?.();
    } catch (err: unknown) {
      const msg = rpcMessage(err);
      const refusal = retryRefusalMessage(msg);
      if (refusal) {
        toast.warning(refusal);
      } else {
        toast.error(msg.includes('stale_revision') ? 'Revisão desatualizada — recarregue e tente novamente.' : msg);
      }
    } finally {
      setRetrying(false);
    }
  }, [recipient.campaign_id, recipient.id, onActionDone]);

  const handleRetryConfirm = useCallback(async () => {
    setRetryOpen(false);
    await doRetry();
  }, [doRetry]);

  const handleBlock = useCallback(async (): Promise<boolean> => {
    setBlocking(true);
    try {
      const phone = recipient.contacts?.phone;
      if (!phone) {
        toast.error('Telefone do contato indisponível para bloqueio.');
        return false;
      }
      const { data, error } = await supabase.rpc('talkx_suppress_contact', {
        p_campaign_id: recipient.campaign_id,
        p_contact_id: recipient.contact_id,
        p_origin: 'manual_block',
        p_phone: phone,
        p_reason: 'Bloqueado manualmente pelo operador',
        p_reason_code: 'manual',
        p_source_message_id: recipient.id,
      });
      if (error) throw error;
      if (data === null) {
        toast.warning('Contato já estava bloqueado.');
      } else {
        toast.success('Contato bloqueado com sucesso.');
      }
      return true;
    } catch (err: unknown) {
      toast.error(rpcMessage(err));
      return false;
    } finally {
      setBlocking(false);
    }
  }, [recipient.campaign_id, recipient.contact_id, recipient.contacts, recipient.id]);

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={handleOpenChat}
        className="text-2xs text-primary hover:underline font-medium"
        title="Abrir conversa"
      >
        Abrir conversa
      </button>
      {canRetry(recipient) && (
        <>
          <button
            type="button"
            onClick={() => setRetryOpen(true)}
            disabled={retrying}
            className="text-2xs text-dash-amber hover:underline font-medium disabled:opacity-50"
            title="Reenviar mensagem"
          >
            {retrying ? 'Reenviando…' : 'Reenviar'}
          </button>
          <AlertDialog open={retryOpen} onOpenChange={setRetryOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reenviar para {contactLabel}?</AlertDialogTitle>
                <AlertDialogDescription>
                  O destinatário voltará para a fila de envio desta campanha.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleRetryConfirm} disabled={retrying}>
                  {retrying ? 'Reenviando…' : 'Reenviar'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
      <BlockButton
        recipient={recipient}
        blocking={blocking}
        setBlocking={setBlocking}
        onBlocked={handleBlock}
        onActionDone={onActionDone}
      />
    </div>
  );
}

function BlockButton({
  recipient,
  blocking,
  setBlocking,
  onBlocked,
  onActionDone,
}: {
  recipient: { id: string; campaign_id: string; contact_id: string; status: string; contacts?: { name?: string | null; phone?: string | null } | null; manual_retry_count?: number | null };
  blocking: boolean;
  setBlocking: (v: boolean) => void;
  onBlocked: () => Promise<boolean>;
  onActionDone?: () => void;
}) {
  const [open, setOpen] = useState(false);

  const handleConfirm = useCallback(async () => {
    setOpen(false);
    if (await onBlocked()) onActionDone?.();
  }, [onBlocked, onActionDone]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={blocking}
        className="text-2xs text-dash-red hover:underline font-medium disabled:opacity-50"
        title="Bloquear contato"
      >
        {blocking ? 'Bloqueando…' : 'Bloquear'}
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bloquear contato?</AlertDialogTitle>
            <AlertDialogDescription>
              {recipient.contacts?.name
                ? `Bloquear "${recipient.contacts.name}" (${recipient.contacts.phone ?? 'sem telefone'})? O contato não receberá mais mensagens desta campanha.`
                : 'Bloquear este contato? Ele não receberá mais mensagens desta campanha.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              disabled={blocking}
              className="bg-dash-red text-dash-red-foreground hover:bg-dash-red/90"
            >
              {blocking ? 'Bloqueando…' : 'Bloquear'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
