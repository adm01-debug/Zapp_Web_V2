import { useState } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Confirmacao em duas etapas da desativacao da conexao (paridade V3 -> V2,
 * t_a369905d). Etapa 1 = abrir o dialogo; etapa 2 = digitar o nome exato da
 * conexao para liberar a acao.
 *
 * ZAPP-15: antes isto apagava a instancia na Evolution e o vinculo local, e o
 * DELETE levava por cascade regras de carteira, grupos, horarios, ausencias,
 * reputacao do numero e logs de saude. Agora a conexao e desconectada e
 * arquivada (removed_at): o historico fica para auditoria.
 */
interface ConnectionDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectionName: string;
  onConfirm: () => void;
}

export function ConnectionDeleteDialog({
  open, onOpenChange, connectionName, onConfirm,
}: ConnectionDeleteDialogProps) {
  const [typedName, setTypedName] = useState('');
  const matches = typedName.trim() === connectionName.trim();

  // Zera o campo ao fechar sem useEffect (o lint barra setState sincrono em
  // efeito): o reset acompanha a mudança de `open` no proprio handler, entao
  // uma reabertura nunca herda o texto da vez anterior.
  const handleOpenChange = (next: boolean) => {
    if (!next) setTypedName('');
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-destructive">Desativar {connectionName}?</AlertDialogTitle>
          <AlertDialogDescription>
            A conexao deixa de enviar e receber mensagens e sai das listas. A instancia e o
            historico ficam guardados para auditoria. Para voltar a usar este numero, conecte-o de novo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="confirm-delete-connection-name">
            Digite <strong>{connectionName}</strong> para confirmar
          </Label>
          <Input
            id="confirm-delete-connection-name"
            value={typedName}
            autoComplete="off"
            placeholder={connectionName}
            onChange={(e) => setTypedName(e.target.value)}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={!matches}
            onClick={onConfirm}
            className="bg-destructive hover:bg-destructive/90"
          >
            Desativar conexao
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
