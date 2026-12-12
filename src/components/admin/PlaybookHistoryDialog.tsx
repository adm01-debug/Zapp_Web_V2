import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, History, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import {
  deletedEntitiesKey,
  entityVersionsKey,
  compararComAtual,
  playbookDaVersao,
  recriarPlaybookExcluido,
  restaurarVersaoDePlaybook,
  useDeletedEntities,
  useEntityVersions,
  type EntityVersionRow,
  type PlaybookAtual,
  type PlaybookSnapshot,
} from '@/hooks/admin/useEntityVersions';
import type { Json } from '@/integrations/supabase/types';

const ENTIDADE = 'playbooks';
const ERRO_CARGA = 'Não foi possível carregar o histórico dos playbooks. Tente novamente.';

function quando(iso: string) {
  const data = new Date(iso);
  return `${formatDistanceToNow(data, { addSuffix: true, locale: ptBR })} · ${format(data, 'dd/MM/yyyy HH:mm')}`;
}

interface PlaybookHistoryDialogProps {
  mode: 'historico' | 'lixeira';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Playbook cujo histórico é mostrado (modo `historico`). */
  playbook?: PlaybookAtual | null;
  /** Ids dos playbooks que existem hoje (modo `lixeira` esconde os já recriados). */
  existingIds?: string[];
  /** Chamado depois de restaurar/recriar, para a lista recarregar. */
  onRestored: () => void | Promise<void>;
}

export function PlaybookHistoryDialog({
  mode,
  open,
  onOpenChange,
  playbook = null,
  existingIds = [],
  onRestored,
}: PlaybookHistoryDialogProps) {
  const queryClient = useQueryClient();
  const historico = mode === 'historico';
  const versoes = useEntityVersions(ENTIDADE, playbook?.id ?? null, open && historico);
  const excluidos = useDeletedEntities(ENTIDADE, existingIds, open && !historico);
  const consulta = historico ? versoes : excluidos;

  const [selecionada, setSelecionada] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [gravando, setGravando] = useState(false);
  // Trava síncrona: clique duplo dispara dois handlers antes de o estado re-renderizar.
  const gravandoRef = useRef(false);

  const linhas = consulta.data?.versions ?? [];
  const nomes = consulta.data?.names ?? {};
  const versaoEscolhida = linhas.find((v) => v.version_number === selecionada) ?? null;

  const executar = async (acao: () => Promise<void>, sucesso: string) => {
    if (gravandoRef.current) return;
    gravandoRef.current = true;
    setGravando(true);
    try {
      await acao();
      toast.success(sucesso);
      await queryClient.invalidateQueries({ queryKey: entityVersionsKey(ENTIDADE, playbook?.id ?? null) });
      await queryClient.invalidateQueries({ queryKey: deletedEntitiesKey(ENTIDADE) });
      setConfirmar(false);
      setSelecionada(null);
      await onRestored();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao restaurar');
      setConfirmar(false);
    } finally {
      gravandoRef.current = false;
      setGravando(false);
    }
  };

  const restaurar = (versao: EntityVersionRow) =>
    executar(
      () => restaurarVersaoDePlaybook(versao.entity_id, versao.data as Json),
      'Versão restaurada (nova versão criada)',
    );
  const recriar = (versao: EntityVersionRow) =>
    executar(() => recriarPlaybookExcluido(versao.entity_id, versao.data as Json), 'Playbook recriado');

  const autor = (versao: EntityVersionRow) =>
    versao.changed_by ? (nomes[versao.changed_by] ?? 'Usuário') : 'Sistema';

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(proximo) => {
          if (!proximo) setSelecionada(null);
          onOpenChange(proximo);
        }}
      >
        <DialogContent aria-describedby={undefined} className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5 text-primary" />
              {historico ? `Histórico — ${playbook?.name ?? ''}` : 'Playbooks excluídos'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {consulta.isLoading ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : consulta.isError ? (
              <div role="alert" className="p-6 flex flex-col items-center gap-3 text-center">
                <AlertCircle className="w-5 h-5 text-destructive" />
                <p className="text-sm text-destructive">{ERRO_CARGA}</p>
                <Button variant="outline" size="sm" onClick={() => void consulta.refetch()}>
                  Tentar novamente
                </Button>
              </div>
            ) : linhas.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {historico
                  ? 'Sem histórico ainda — as próximas edições aparecem aqui'
                  : 'Nenhum playbook excluído'}
              </p>
            ) : (
              <ul className="space-y-2">
                {linhas.map((versao) => {
                  const dados = playbookDaVersao(versao.data as Json);
                  const ativa = versao.version_number === selecionada;
                  return (
                    <li key={versao.id} className="rounded-lg border border-border/40 p-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          aria-pressed={historico ? ativa : undefined}
                          className="text-left flex-1 space-y-0.5"
                          onClick={() => historico && setSelecionada(ativa ? null : versao.version_number)}
                          disabled={!historico}
                        >
                          <span className="flex items-center gap-2">
                            {historico ? (
                              <Badge variant="outline" className="text-3xs">v{versao.version_number}</Badge>
                            ) : (
                              <span className="text-sm font-medium">{dados.name || 'Sem nome'}</span>
                            )}
                            <span className="text-xs">{versao.change_summary ?? '—'}</span>
                          </span>
                          <span className="block text-3xs text-muted-foreground">
                            {quando(versao.created_at)} · {autor(versao)}
                          </span>
                        </button>
                        {!historico && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={gravando}
                            onClick={() => void recriar(versao)}
                          >
                            Recriar
                          </Button>
                        )}
                      </div>

                      {historico && ativa && playbook && (
                        <div className="space-y-2">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-muted-foreground">
                                <th className="font-normal pr-2">Campo</th>
                                <th className="font-normal pr-2">Esta versão</th>
                                <th className="font-normal">Atual</th>
                              </tr>
                            </thead>
                            <tbody>
                              {compararComAtual(dados, playbook).map((d) => (
                                <tr key={d.campo} className={d.mudou ? 'text-warning' : undefined}>
                                  <td className="pr-2">{d.campo}</td>
                                  <td className="pr-2">{d.versao}</td>
                                  <td>{d.atual}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <Button size="sm" disabled={gravando} onClick={() => setConfirmar(true)}>
                            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                            Restaurar esta versão
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurar esta versão?</AlertDialogTitle>
            <AlertDialogDescription>
              O playbook volta ao conteúdo da versão {versaoEscolhida?.version_number}. Isso cria uma nova versão e
              não apaga o histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={gravando || !versaoEscolhida}
              onClick={(event) => {
                event.preventDefault();
                if (versaoEscolhida) void restaurar(versaoEscolhida);
              }}
            >
              Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
