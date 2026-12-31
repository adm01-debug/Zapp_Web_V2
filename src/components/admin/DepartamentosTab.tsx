/**
 * Aba Departamentos — o que cada departamento tem, pela `departments_overview()`.
 *
 * A gestão de departamentos do app abre um departamento por vez e mostra membros,
 * convites, WhatsApp e auditoria DAQUELE departamento. Nenhuma tela respondia
 * "quantas pessoas, filas e conversas cada um tem" nem apontava o departamento ativo
 * sem ninguém dentro (ou sem fila nenhuma) — e a RPC que conta isso no banco não
 * tinha chamador.
 */
import { useMemo, useState } from 'react';
import { AlertCircle, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ExcluirDepartamentoDialog } from './ExcluirDepartamentoDialog';
import {
  departamentoPrecisaDeAtencao,
  useVisaoGeralDeDepartamentos,
  type DepartamentoVisaoGeral,
} from '@/hooks/admin/useVisaoGeralDeDepartamentos';
import { useSituacaoDoDepartamento } from '@/hooks/admin/useSituacaoDoDepartamento';
import { describeAccessError } from '@/lib/rlsError';

function Indicador({ titulo, valor, testId, alerta }: { titulo: string; valor: number; testId: string; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p
        data-testid={testId}
        className={alerta && valor > 0 ? 'mt-1 text-xl font-semibold text-destructive' : 'mt-1 text-xl font-semibold text-foreground'}
      >
        {valor}
      </p>
    </div>
  );
}

function Situacao({ departamento }: { departamento: DepartamentoVisaoGeral }) {
  if (departamento.is_active !== true) {
    return <Badge variant="destructive">Desativado</Badge>;
  }
  if (departamento.member_count === 0) {
    return <Badge variant="destructive">Ativo sem ninguém</Badge>;
  }
  if (departamento.queue_count === 0) {
    return <Badge variant="destructive">Sem fila</Badge>;
  }
  return <Badge variant="subtle">Ativo</Badge>;
}

export function DepartamentosTab() {
  const { departamentos, resumo, carregando, erro, recarregar } = useVisaoGeralDeDepartamentos(true);
  const situacao = useSituacaoDoDepartamento();
  const [aDesativar, setADesativar] = useState<DepartamentoVisaoGeral | null>(null);
  const [termo, setTermo] = useState('');
  const [soPendencias, setSoPendencias] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<DepartamentoVisaoGeral | null>(null);

  const visiveis = useMemo(() => {
    const busca = termo.trim().toLowerCase();
    return departamentos.filter((departamento) => {
      if (soPendencias && !departamentoPrecisaDeAtencao(departamento)) return false;
      if (!busca) return true;
      return (departamento.name ?? '').toLowerCase().includes(busca);
    });
  }, [departamentos, soPendencias, termo]);

  const mudarSituacao = (departamento: DepartamentoVisaoGeral, ativo: boolean) => {
    const nome = departamento.name ?? 'Departamento';
    situacao.mutate(
      { departmentId: departamento.department_id, ativo },
      {
        onSuccess: () => {
          setADesativar(null);
          toast.success(ativo ? `${nome} foi reativado.` : `${nome} foi desativado.`);
        },
        onError: (falha) => toast.error(describeAccessError(falha)),
      },
    );
  };

  if (erro) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center" data-testid="departamentos-erro">
          <AlertCircle aria-hidden="true" className="h-8 w-8 text-destructive" />
          <p role="alert" className="text-muted-foreground">{erro}</p>
          <Button variant="outline" onClick={() => void recarregar()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (carregando) {
    return (
      <div className="flex justify-center py-12" data-testid="departamentos-carregando">
        <RefreshCw aria-hidden="true" className="h-8 w-8 text-muted-foreground motion-safe:animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Indicador titulo="Departamentos" valor={resumo.total} testId="resumo-departamentos" />
        <Indicador titulo="Ativos" valor={resumo.ativos} testId="resumo-ativos" />
        <Indicador titulo="Ativos sem ninguém" valor={resumo.ativosSemMembro} testId="resumo-sem-membro" alerta />
        <Indicador titulo="Ativos sem fila" valor={resumo.ativosSemFila} testId="resumo-sem-fila" alerta />
        <Indicador titulo="Pessoas alocadas" valor={resumo.membros} testId="resumo-membros" />
      </div>

      {resumo.ativosSemMembro > 0 && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 text-destructive" />
          {resumo.ativosSemMembro} departamento(s) estão ativos sem ninguém dentro: o que cair ali não tem quem atender.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder="Buscar por departamento..."
          aria-label="Buscar departamentos"
          value={termo}
          onChange={(event) => setTermo(event.target.value)}
        />
        <Button
          size="sm"
          variant={soPendencias ? 'default' : 'outline'}
          aria-pressed={soPendencias}
          onClick={() => setSoPendencias((valor) => !valor)}
        >
          Só quem precisa de atenção
        </Button>
        <Button size="sm" variant="outline" onClick={() => void recarregar()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Departamento</TableHead>
            <TableHead className="text-right">Pessoas</TableHead>
            <TableHead className="text-right">Filas</TableHead>
            <TableHead className="text-right">Conversas</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                {departamentos.length === 0
                  ? 'Nenhum departamento cadastrado neste ambiente.'
                  : 'Nenhum departamento encontrado com esse filtro.'}
              </TableCell>
            </TableRow>
          )}
          {visiveis.map((departamento) => (
            <TableRow key={departamento.department_id}>
              <TableCell className="font-medium text-foreground">{departamento.name ?? 'Sem nome'}</TableCell>
              <TableCell className="text-right">{departamento.member_count}</TableCell>
              <TableCell className="text-right">{departamento.queue_count}</TableCell>
              <TableCell className="text-right">{departamento.conversation_count}</TableCell>
              <TableCell><Situacao departamento={departamento} /></TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={situacao.isPending}
                  aria-label={`${departamento.is_active === true ? 'Desativar' : 'Reativar'} ${departamento.name ?? 'departamento sem nome'}`}
                  onClick={() => {
                    if (departamento.is_active === true) setADesativar(departamento);
                    else mudarSituacao(departamento, true);
                  }}
                >
                  {departamento.is_active === true ? 'Desativar' : 'Reativar'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-1"
                  aria-label={`Excluir ${departamento.name ?? 'departamento sem nome'}`}
                  onClick={() => setParaExcluir(departamento)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ExcluirDepartamentoDialog
        departamento={paraExcluir}
        destinos={departamentos.filter((d) => d.department_id !== paraExcluir?.department_id)}
        onFechar={() => setParaExcluir(null)}
        onExcluido={(resumo) => {
          const movidos = resumo.membrosMovidos > 0 || resumo.conversasMovidas > 0
            ? ` ${resumo.membrosMovidos} pessoa(s) e ${resumo.conversasMovidas} conversa(s) foram movidas.`
            : '';
          toast.success(`Departamento "${resumo.nome ?? 'sem nome'}" excluído.${movidos}`);
          void recarregar();
        }}
        onErro={(mensagem) => toast.error(mensagem)}
      />
      <AlertDialog open={aDesativar !== null} onOpenChange={(aberto) => { if (!aberto) setADesativar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar {aDesativar?.name ?? 'departamento'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Ele sai das listas de escolha, mas nada é apagado: {aDesativar?.member_count ?? 0} pessoa(s) e{' '}
              {aDesativar?.conversation_count ?? 0} conversa(s) de equipe continuam vinculadas. Você pode reativar quando quiser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={situacao.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={situacao.isPending}
              onClick={(evento) => {
                // O diálogo só fecha quando o banco confirma.
                evento.preventDefault();
                if (aDesativar) mudarSituacao(aDesativar, false);
              }}
            >
              {situacao.isPending ? 'Desativando...' : 'Desativar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
