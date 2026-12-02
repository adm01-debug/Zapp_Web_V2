/**
 * IA-094 — rascunho "promessa salva → tarefa".
 *
 * Uma promessa já salva na memória da conversa (o atendente registrou e salvou;
 * nenhum outro código grava `conversation_memory`) vira tarefa em Meu trabalho.
 * O rascunho abre com o texto da promessa como título (editável) e prazo
 * opcional; nada é criado sem o clique em "Criar".
 *
 * Só ESTE componente chama `useMyWorkItems` e ele só monta depois do clique em
 * "Criar tarefa": abrir a memória não abre consulta nem canal de tarefas.
 *
 * A chave idempotente vem de `promiseTaskKey(contato, texto ORIGINAL da
 * promessa)` — não do título editado —, então a mesma promessa não vira duas
 * tarefas do mesmo atendente em outra sessão ou em outro clique. O 23505 do
 * índice único volta como `null` em `createAndGetId`; o aviso "Tarefa já
 * existe" substitui o "Tarefa criada" do hook pelo mesmo id de toast.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMyWorkItems, TAREFA_CRIADA_TOAST_ID } from '@/hooks/tasks/useMyWorkItems';
import { promiseTaskKey } from '@/lib/tasks/promiseTaskKey';
import { PrazoField } from '@/components/tasks/shared/new-task/PrazoField';

interface PromessaTarefaRascunhoProps {
  contactId: string;
  /** Texto da promessa como está salvo — base da chave idempotente. */
  promessa: string;
  onClose: () => void;
}

export function PromessaTarefaRascunho({ contactId, promessa, onClose }: PromessaTarefaRascunhoProps) {
  const { createAndGetId, isCreating } = useMyWorkItems({ contactId });
  const [titulo, setTitulo] = useState(promessa);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const ocupado = enviando || isCreating;

  const criar = async () => {
    const title = titulo.trim();
    if (!title || ocupado) return;
    setEnviando(true);
    try {
      const clientTaskId = await promiseTaskKey(contactId, promessa);
      const id = await createAndGetId({ title, contactId, dueDate, clientTaskId });
      if (id === null) {
        toast.info('Já existe uma tarefa desta promessa (pode ter sido cancelada)', { id: TAREFA_CRIADA_TOAST_ID });
      }
      onClose();
    } catch {
      // Erro diferente de 23505: o hook já avisou ("Erro ao criar tarefa").
      // O rascunho segue aberto para tentar de novo.
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mt-1 space-y-2 rounded border border-border bg-background p-2" data-testid="promessa-tarefa-rascunho">
      <Input
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        aria-label="Título da tarefa"
        className="h-7 text-xs"
      />
      <PrazoField value={dueDate} onChange={setDueDate} />
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => void criar()}
          disabled={ocupado || titulo.trim().length === 0}
          className="h-7 text-xs"
        >
          {ocupado ? 'Criando...' : 'Criar'}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={ocupado} className="h-7 text-xs">
          Cancelar
        </Button>
      </div>
    </div>
  );
}
