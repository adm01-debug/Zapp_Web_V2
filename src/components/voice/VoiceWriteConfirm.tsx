import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { descreverEscrita, type EscritaPendente } from '@/hooks/voice/acaoDeEscritaDeVoz';

interface Props {
  /** `null` = nada pendente; o diálogo fica fechado. */
  pendente: EscritaPendente | null;
  gravando: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmação das duas ações de voz que GRAVAM (transferir conversa, criar
 * nota).
 *
 * Por que existe: sem ela, um erro de reconhecimento de fala reatribuiria o
 * atendimento de alguém ou gravaria uma nota errada no contato — por isso essas
 * duas ações de `voice-copilot-action` ficaram anos sem chamador. O assistente
 * entende a intenção, mostra exatamente o que vai acontecer, e só o clique
 * grava.
 *
 * O texto vem de `descreverEscrita`, o mesmo que o assistente fala, para o que
 * se ouve e o que se lê não divergirem.
 */
export function VoiceWriteConfirm({ pendente, gravando, onConfirm, onCancel }: Props) {
  return (
    <AlertDialog
      open={pendente !== null}
      onOpenChange={(aberto) => {
        // Fechar por Esc/clique fora é cancelar. Durante a gravação não fecha:
        // o operador não pode achar que cancelou algo que já está indo.
        if (!aberto && !gravando) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {pendente?.fonte === 'assign_conversation' ? 'Transferir conversa' : 'Gravar nota'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {pendente ? descreverEscrita(pendente) : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {/* Sem `onClick`: o Cancel do Radix já fecha o diálogo, e o fechamento
              cai em `onOpenChange` abaixo. Com os dois, `onCancel` rodava duas
              vezes no mesmo clique. */}
          <AlertDialogCancel disabled={gravando}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={gravando}
            onClick={(evento) => {
              // Sem o preventDefault o Radix fecha antes de `onConfirm` rodar,
              // e o estado de "gravando" nunca aparece na tela.
              evento.preventDefault();
              onConfirm();
            }}
          >
            {gravando ? 'Gravando…' : 'Confirmar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
