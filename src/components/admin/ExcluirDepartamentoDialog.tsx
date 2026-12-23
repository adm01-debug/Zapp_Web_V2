/**
 * Diálogo de exclusão de departamento — a única entrada de UI da RPC
 * `delete_department`, que até aqui só podia ser chamada por SQL.
 *
 * São dois passos porque o contrato da RPC tem dois: sem destino ela devolve
 * `department_in_use` com as contagens em vez de apagar, e é essa resposta que
 * monta a segunda tela ("para onde mover"). Departamento vazio some no primeiro
 * passo, sem escolha nenhuma.
 */
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import {
  useExcluirDepartamento,
  type DepartamentoEmUso,
} from '@/hooks/admin/useExcluirDepartamento';

export interface DestinoDeMudanca {
  department_id: string;
  name: string | null;
}

export interface ExcluirDepartamentoDialogProps {
  /** Departamento escolhido; `null` fecha o diálogo. */
  departamento: { department_id: string; name: string | null } | null;
  /** Os OUTROS departamentos, candidatos a receber pessoas e conversas. */
  destinos: DestinoDeMudanca[];
  onFechar: () => void;
  /** Chamado só quando a exclusão aconteceu de verdade, com o resumo para o aviso. */
  onExcluido: (resumo: { nome: string | null; membrosMovidos: number; conversasMovidas: number }) => void;
  onErro: (mensagem: string) => void;
}

function frase(emUso: DepartamentoEmUso): string {
  const partes: string[] = [];
  if (emUso.membros > 0) partes.push(`${emUso.membros} pessoa(s)`);
  if (emUso.conversas > 0) partes.push(`${emUso.conversas} conversa(s) de equipe`);
  if (emUso.filas > 0) partes.push(`${emUso.filas} fila(s) de atendimento`);
  return partes.join(', ');
}

export function ExcluirDepartamentoDialog({
  departamento,
  destinos,
  onFechar,
  onExcluido,
  onErro,
}: ExcluirDepartamentoDialogProps) {
  const { excluir, excluindo } = useExcluirDepartamento();
  // O passo 2 guarda A QUAL departamento pertence: trocar de departamento (ou
  // fechar e reabrir em outro) não pode mostrar as contagens do anterior. Derivar
  // no render dispensa efeito e o setState em cascata que ele traria.
  const [passo2, setPasso2] = useState<{ id: string; dados: DepartamentoEmUso } | null>(null);
  const emUso = passo2 && passo2.id === departamento?.department_id ? passo2.dados : null;

  const nome = departamento?.name ?? 'sem nome';

  const rodar = async (moverPara?: string) => {
    if (!departamento || excluindo) return;
    const resultado = await excluir(departamento.department_id, moverPara);
    if (resultado.tipo === 'excluido') {
      onExcluido({
        nome: resultado.nome ?? departamento.name,
        membrosMovidos: resultado.membrosMovidos,
        conversasMovidas: resultado.conversasMovidas,
      });
      onFechar();
      return;
    }
    if (resultado.tipo === 'em-uso') {
      setPasso2({ id: departamento.department_id, dados: resultado });
      return;
    }
    onErro(resultado.mensagem);
    onFechar();
  };

  return (
    <AlertDialog open={departamento !== null} onOpenChange={(aberto) => { if (!aberto) onFechar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {emUso ? `Mover o que está em "${nome}"` : `Excluir o departamento "${nome}"?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {emUso
              ? `Este departamento ainda tem ${frase(emUso)}. Escolha para onde isso vai antes de excluir — nada é apagado, só muda de departamento.`
              : 'A exclusão não tem volta. Se houver gente, conversas ou filas no departamento, você escolhe o destino no próximo passo.'}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {emUso && (
          <div className="max-h-64 space-y-2 overflow-y-auto" data-testid="destinos-de-mudanca">
            {destinos.length === 0 ? (
              <p role="alert" className="text-sm text-muted-foreground">
                Não há outro departamento para receber. Crie um departamento ou tire as pessoas deste antes de excluir.
              </p>
            ) : (
              destinos.map((destino) => (
                <Button
                  key={destino.department_id}
                  variant="outline"
                  className="w-full justify-start"
                  disabled={excluindo}
                  onClick={() => { void rodar(destino.department_id); }}
                >
                  Mover para {destino.name ?? 'sem nome'} e excluir
                </Button>
              ))
            )}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
          {!emUso && (
            <AlertDialogAction
              disabled={excluindo}
              onClick={(evento) => {
                // O Action do Radix fecha o diálogo ao clicar; aqui o passo 2 precisa
                // continuar aberto quando a RPC responder `department_in_use`.
                evento.preventDefault();
                void rodar();
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {excluindo ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
