import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { GenericEmptyState } from '@/components/ui/GenericEmptyState';
import { Loader2, RefreshCw, Trash2, ArrowRight, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTarefaTimesDp } from '@/hooks/admin/useTarefaTimesDp';

/**
 * Tela do de-para de departamentos do DP (`tarefa_times_dp`).
 *
 * Mostra os departamentos que ja chegaram do Departamento Pessoal, quantos colaboradores
 * dependem de cada um e qual departamento do Zapp passa a valer. Sem a linha de de-para,
 * `public.tarefas_aplicar_colaborador` usa o departamento cru do DP e devolve
 * `'aviso': 'departamento_sem_de_para'`.
 */
export function TarefaTimesDpPanel() {
  const {
    linhas, origens, loading, isError, erro, refetch, isRefetching,
    salvarDePara, salvando, removerDePara, removendo,
  } = useTarefaTimesDp();

  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');

  const destinoPorOrigem = new Map(linhas.map((linha) => [linha.origem, linha.destino]));

  async function aoSalvar(evento: React.FormEvent) {
    evento.preventDefault();
    try {
      await salvarDePara({ origem, destino });
      toast.success('De-para salvo.');
      setOrigem('');
      setDestino('');
    } catch (causa) {
      toast.error(causa instanceof Error ? causa.message : 'Não foi possível salvar o de-para.');
    }
  }

  async function aoRemover(chave: string) {
    try {
      await removerDePara(chave);
      toast.success('De-para removido.');
    } catch (causa) {
      toast.error(causa instanceof Error ? causa.message : 'Não foi possível remover o de-para.');
    }
  }

  return (
    <Card data-testid="depara-painel">
      <CardHeader>
        <CardTitle>Departamentos do DP</CardTitle>
        <CardDescription>
          Para cada departamento que chega do Departamento Pessoal, qual departamento do Zapp passa a
          valer. Sem o de-para, o colaborador entra com o departamento cru do DP.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <form onSubmit={aoSalvar} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="depara-origem">Departamento no DP</Label>
            <Input
              id="depara-origem"
              value={origem}
              onChange={(evento) => setOrigem(evento.target.value)}
              placeholder="id ou nome que o DP manda"
              disabled={salvando}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="depara-destino">Departamento no Zapp</Label>
            <Input
              id="depara-destino"
              value={destino}
              onChange={(evento) => setDestino(evento.target.value)}
              placeholder="departamento que passa a valer"
              disabled={salvando}
            />
          </div>
          <Button type="submit" disabled={salvando || !origem.trim() || !destino.trim()}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Salvar'}
          </Button>
        </form>

        {loading ? (
          <div className="space-y-2" data-testid="depara-carregando">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <div className="space-y-3" data-testid="depara-erro" role="alert">
            <p className="text-sm text-destructive">{erro ?? 'Não foi possível carregar o de-para.'}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
              {isRefetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="mr-2 h-4 w-4" aria-hidden />}
              Tentar de novo
            </Button>
          </div>
        ) : origens.length === 0 && linhas.length === 0 ? (
          <div data-testid="depara-vazio">
            <GenericEmptyState
              icon={Building2}
              title="Nenhum departamento veio do DP ainda"
              description="Assim que o primeiro colaborador chegar com departamento, ele aparece aqui para ser mapeado."
            />
          </div>
        ) : (
          <ul className="space-y-2" data-testid="depara-lista">
            {origens.map((item) => {
              const destinoAtual = destinoPorOrigem.get(item.origem);
              return (
                <li
                  key={item.origem}
                  className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm"
                >
                  <code className="font-mono text-xs">{item.origem}</code>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                  {destinoAtual ? (
                    <code className="font-mono text-xs">{destinoAtual}</code>
                  ) : (
                    <Badge variant="outline">sem de-para</Badge>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {item.colaboradores === 1 ? '1 colaborador' : `${item.colaboradores} colaboradores`}
                  </span>
                  {destinoAtual ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void aoRemover(item.origem)}
                      disabled={removendo}
                      aria-label={`Remover de-para de ${item.origem}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setOrigem(item.origem); setDestino(''); }}
                    >
                      Mapear
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
