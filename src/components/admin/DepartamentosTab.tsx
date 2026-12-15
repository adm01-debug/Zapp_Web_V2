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
import { AlertCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  departamentoPrecisaDeAtencao,
  useVisaoGeralDeDepartamentos,
  type DepartamentoVisaoGeral,
} from '@/hooks/admin/useVisaoGeralDeDepartamentos';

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
  const [termo, setTermo] = useState('');
  const [soPendencias, setSoPendencias] = useState(false);

  const visiveis = useMemo(() => {
    const busca = termo.trim().toLowerCase();
    return departamentos.filter((departamento) => {
      if (soPendencias && !departamentoPrecisaDeAtencao(departamento)) return false;
      if (!busca) return true;
      return (departamento.name ?? '').toLowerCase().includes(busca);
    });
  }, [departamentos, soPendencias, termo]);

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
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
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
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
