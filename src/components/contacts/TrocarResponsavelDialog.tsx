import { useState } from 'react';
import { Loader2, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { useAgents } from '@/hooks/crm/useAgents';
import { applyContactFieldUpdate } from '@/services/contact-bulk.service';

/**
 * CT-082 — "Trocar responsável" de UM contato, na ficha.
 *
 * Grava pelo mesmo caminho do "Atribuir" em massa (`applyContactFieldUpdate`
 * com `assigned_to`): o histórico vem do gatilho `trg_log_assignment_change`
 * (lido pela aba Histórico) e a regra de quem pode atribuir fica no banco
 * (`prevent_contact_assignee_hijack`, erro 42501, e a RLS de UPDATE, 0 linhas).
 * Não usa a RPC `transfer_conversation`: ela mexe no status e na posse da
 * conversa do Inbox, não na carteira.
 *
 * Usa Dialog (role=dialog) e não DropdownMenu: o Esc central da tela de
 * Contatos só respeita dialog/alertdialog abertos — um menu aberto faria o Esc
 * fechar o menu e a ficha juntos.
 */
interface TrocarResponsavelDialogProps {
  contactId: string;
  contactName: string;
  /** Chamado só quando o banco confirmou a troca. */
  onAlterado: () => void;
}

function codigoDoErro(erro: unknown): string | undefined {
  if (erro && typeof erro === 'object' && 'code' in erro) {
    const code = (erro as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export function TrocarResponsavelDialog({ contactId, contactName, onAlterado }: TrocarResponsavelDialogProps) {
  const [aberto, setAberto] = useState(false);
  const [salvandoPara, setSalvandoPara] = useState<string | null>(null);

  const trocar = async (agenteId: string, agenteNome: string) => {
    setSalvandoPara(agenteId);
    try {
      const outcome = await applyContactFieldUpdate([contactId], { assigned_to: agenteId });
      if (outcome.succeeded.includes(contactId)) {
        toast.success(`Responsável alterado para ${agenteNome}`);
        setAberto(false);
        onAlterado();
        return;
      }
      const semPermissao =
        outcome.refused.length > 0 || outcome.failed.some((f) => codigoDoErro(f.error) === '42501');
      toast.error(
        semPermissao
          ? `Sem permissão para atribuir este contato a ${agenteNome}.`
          : 'Erro ao trocar o responsável. Nada foi alterado.',
      );
    } catch {
      toast.error('Erro ao trocar o responsável. Nada foi alterado.');
    } finally {
      setSalvandoPara(null);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(proximo) => { if (!salvandoPara) setAberto(proximo); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full gap-2">
          <UserCog className="h-4 w-4" />
          Trocar responsável
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Trocar responsável</DialogTitle>
          <DialogDescription>
            Escolha quem passa a responder por {contactName}. A troca fica no histórico do contato.
          </DialogDescription>
        </DialogHeader>
        <ListaDeAtendentes salvandoPara={salvandoPara} onEscolher={trocar} />
      </DialogContent>
    </Dialog>
  );
}

/** Só monta (e só consulta os atendentes) com o diálogo aberto. */
function ListaDeAtendentes({
  salvandoPara, onEscolher,
}: {
  salvandoPara: string | null;
  onEscolher: (agenteId: string, agenteNome: string) => void;
}) {
  const { agents, isLoading, errors, refetch } = useAgents();

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Carregando atendentes…
      </p>
    );
  }
  if (errors.profiles) {
    return (
      <div className="flex flex-col items-start gap-2" role="alert">
        <p className="text-sm text-destructive">Não foi possível carregar os atendentes.</p>
        <Button variant="outline" size="sm" onClick={() => { void refetch(); }}>Tentar de novo</Button>
      </div>
    );
  }
  if (agents.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhum atendente ativo para atribuir.</p>;
  }

  return (
    <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto" aria-label="Atendentes">
      {agents.map((agente) => (
        <li key={agente.id}>
          <Button
            variant="ghost"
            className="w-full justify-between gap-2"
            disabled={salvandoPara !== null}
            onClick={() => onEscolher(agente.id, agente.name)}
          >
            <span className="truncate">{agente.name}</span>
            {salvandoPara === agente.id && <Loader2 className="h-4 w-4 animate-spin" aria-label="Salvando" />}
          </Button>
        </li>
      ))}
    </ul>
  );
}
