import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Lock, ShieldOff } from 'lucide-react';
import {
  rotuloCapacidade,
  textoDoSinal,
  useAIAnomaliaAcoes,
  useAIAnomalias,
} from '@/hooks/analytics/useAIAnomalias';

const ROTULO_ESCOPO: Record<string, string> = {
  usuario: 'Usuário',
  departamento: 'Departamento',
  capacidade: 'Capacidade',
};

const ROTULO_STATUS: Record<string, string> = {
  aberto: 'Aberto',
  reconhecido: 'Reconhecido',
  resolvido: 'Resolvido',
};

function dataCurta(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/**
 * IA-058 — alerta de consumo anômalo e bloqueio por capacidade.
 *
 * A tela é o que faz o alerta existir para alguém: sem ela, o incidente nascia no
 * banco e o bloqueio recusava a chamada sem que o operador soubesse por quê. As
 * ações são as do ciclo do projeto — reconhecer (dizer "eu vi", sem liberar
 * nada) e liberar (retomada MANUAL, com motivo obrigatório, porque liberar sem
 * tratar repete o gasto).
 */
export function AIAnomaliasTab() {
  const { incidentes, capacidades, isLoading, isError, error, refetch } = useAIAnomalias();
  const { reconhecer, resolver, liberar } = useAIAnomaliaAcoes();
  const [motivo, setMotivo] = useState<Record<string, string>>({});

  const bloqueadas = capacidades.filter(c => c.status === 'bloqueada');
  const abertos = incidentes.filter(i => i.status !== 'resolvido');
  const mensagemErro = error instanceof Error ? error.message : 'A consulta falhou. Tente novamente.';

  const liberarCapacidade = (c: { modality: string; purpose: string }) => {
    const chave = `${c.modality}/${c.purpose}`;
    const texto = (motivo[chave] ?? '').trim();
    if (texto === '') {
      toast.error('Descreva o motivo da liberação: fica registrado quem liberou e por quê.');
      return;
    }
    liberar.mutate({ ...c, motivo: texto }, {
      onSuccess: () => toast.success(`${chave} voltou a atender.`),
      onError: (e) => toast.error(`Não foi possível liberar: ${e instanceof Error ? e.message : String(e)}`),
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-3">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card role="alert">
        <CardContent className="py-8 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">Não foi possível carregar os alertas de consumo</p>
          <p className="text-xs text-muted-foreground">{mensagemErro}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Tentar de novo</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Lock className="w-4 h-4" aria-hidden="true" />
            Capacidades pausadas
            <Badge variant={bloqueadas.length > 0 ? 'destructive' : 'secondary'}>
              {bloqueadas.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {bloqueadas.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">Nenhuma capacidade de IA está pausada.</p>
          ) : (
            <ul className="space-y-3">
              {bloqueadas.map(c => {
                const chave = `${c.modality}/${c.purpose}`;
                return (
                  <li key={chave} className="rounded-md border p-3 space-y-2" data-testid={`capacidade-${chave}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">{chave}</p>
                        <p className="text-xs text-muted-foreground">
                          Pausada em {dataCurta(c.bloqueado_em)}{c.motivo ? ` — ${c.motivo}` : ''}
                        </p>
                      </div>
                      <Badge variant="destructive">bloqueada</Badge>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        value={motivo[chave] ?? ''}
                        onChange={(e) => setMotivo({ ...motivo, [chave]: e.target.value })}
                        placeholder="Motivo da liberação (fica registrado)"
                        aria-label={`Motivo da liberação de ${chave}`}
                        maxLength={300}
                      />
                      <Button
                        size="sm"
                        onClick={() => liberarCapacidade(c)}
                        disabled={liberar.isPending}
                      >
                        <ShieldOff className="w-4 h-4 mr-1" aria-hidden="true" /> Liberar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            Incidentes sem resolução
            <Badge variant={abertos.length > 0 ? 'destructive' : 'secondary'}>{abertos.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {incidentes.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              Nenhuma anomalia registrada. O sinal só dispara acima do limiar configurado e com amostra suficiente.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground border-b">
                    <th className="py-2 pr-3 font-medium">Escopo</th>
                    <th className="py-2 pr-3 font-medium">Alvo</th>
                    <th className="py-2 pr-3 font-medium">Sinal</th>
                    <th className="py-2 pr-3 font-medium">Situação</th>
                    <th className="py-2 pr-3 font-medium">Detectado</th>
                    <th className="py-2 font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {incidentes.map(i => (
                    <tr key={i.id} className="border-b last:border-0 align-top">
                      <td className="py-2 pr-3">{ROTULO_ESCOPO[i.escopo] ?? i.escopo}</td>
                      <td className="py-2 pr-3 font-mono text-xs break-all">
                        {i.escopo === 'capacidade' ? rotuloCapacidade(i) : i.alvo_id}
                      </td>
                      <td className="py-2 pr-3">{textoDoSinal(i)}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={i.status === 'resolvido' ? 'secondary' : 'destructive'}>
                          {ROTULO_STATUS[i.status] ?? i.status}
                        </Badge>
                        {i.ocorrencias > 1 && (
                          <span className="text-xs text-muted-foreground ml-1">{i.ocorrencias}x</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-xs text-muted-foreground">{dataCurta(i.ultima_deteccao)}</td>
                      <td className="py-2">
                        {i.status === 'aberto' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mr-2"
                            onClick={() => reconhecer.mutate(i.id, {
                              onSuccess: () => toast.success('Incidente reconhecido.'),
                              onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
                            })}
                            disabled={reconhecer.isPending}
                          >
                            Reconhecer
                          </Button>
                        )}
                        {i.status !== 'resolvido' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => resolver.mutate(i.id, {
                              onSuccess: () => toast.success('Incidente resolvido.'),
                              onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
                            })}
                            disabled={resolver.isPending}
                          >
                            <CheckCircle2 className="w-4 h-4 mr-1" aria-hidden="true" /> Resolver
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
