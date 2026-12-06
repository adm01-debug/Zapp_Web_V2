/**
 * Aba Identidades — quem tem acesso a quê, pela `get_identity_matrix()`.
 *
 * A aba Usuários lê `profiles` e o papel em cache. Esta lê a matriz do banco, que
 * junta o lado Auth (e-mail confirmado, último login, banimento) com os papéis reais
 * de `user_roles` e as permissões efetivas. Era o único lugar onde "o papel na tela
 * não é o papel que as policies aplicam" ficava visível — e não tinha tela.
 */
import { useMemo, useState } from 'react';
import { AlertCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  formatarDataHora,
  papelEstaDivergente,
  precisaDeAtencao,
  separarLista,
  useMatrizDeIdentidades,
  type Identidade,
} from '@/hooks/admin/useMatrizDeIdentidades';

const ROTULO_DE_PAPEL: Record<string, string> = {
  admin: 'Administrador',
  supervisor: 'Supervisor',
  agent: 'Atendente',
};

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

function Situacao({ identidade }: { identidade: Identidade }) {
  if (identidade.is_banned === true) {
    return <Badge variant="destructive">Banido no login</Badge>;
  }
  if (identidade.is_active !== true) {
    return <Badge variant="destructive">Perfil inativo</Badge>;
  }
  return <Badge variant="subtle">Ativo</Badge>;
}

export function IdentidadesTab() {
  const { identidades, resumo, carregando, erro, recarregar } = useMatrizDeIdentidades(true);
  const [termo, setTermo] = useState('');
  const [soPendencias, setSoPendencias] = useState(false);

  const visiveis = useMemo(() => {
    const busca = termo.trim().toLowerCase();
    return identidades.filter((identidade) => {
      if (soPendencias && !precisaDeAtencao(identidade)) return false;
      if (!busca) return true;
      return (
        (identidade.email ?? '').toLowerCase().includes(busca) ||
        (identidade.display_name ?? '').toLowerCase().includes(busca) ||
        (identidade.user_roles_list ?? '').toLowerCase().includes(busca)
      );
    });
  }, [identidades, soPendencias, termo]);

  if (erro) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center" data-testid="identidades-erro">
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
      <div className="flex justify-center py-12" data-testid="identidades-carregando">
        <RefreshCw aria-hidden="true" className="h-8 w-8 text-muted-foreground motion-safe:animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Indicador titulo="Pessoas com login" valor={resumo.total} testId="resumo-total" />
        <Indicador titulo="Banidas" valor={resumo.banidos} testId="resumo-banidos" alerta />
        <Indicador titulo="Sem papel" valor={resumo.semPapel} testId="resumo-sem-papel" alerta />
        <Indicador titulo="Papel divergente" valor={resumo.papelDivergente} testId="resumo-papel-divergente" alerta />
        <Indicador titulo="Nunca entraram" valor={resumo.nuncaEntraram} testId="resumo-nunca-entraram" />
      </div>

      {resumo.semPapel > 0 && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 text-destructive" />
          {resumo.semPapel} pessoa(s) entram no sistema sem nenhum papel: não têm permissão alguma.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder="Buscar por nome, e-mail ou papel..."
          aria-label="Buscar identidades"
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
            <TableHead>Pessoa</TableHead>
            <TableHead>Papéis que valem</TableHead>
            <TableHead className="text-right">Permissões</TableHead>
            <TableHead>Último acesso</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                {identidades.length === 0
                  ? 'Nenhuma pessoa com login neste ambiente.'
                  : 'Nenhuma pessoa encontrada com esse filtro.'}
              </TableCell>
            </TableRow>
          )}
          {visiveis.map((identidade) => {
            const papeis = separarLista(identidade.user_roles_list);
            const permissoes = separarLista(identidade.effective_permissions).length;
            const divergente = papelEstaDivergente(identidade);
            return (
              <TableRow key={identidade.auth_user_id}>
                <TableCell>
                  <p className="font-medium text-foreground">{identidade.display_name ?? 'Sem nome'}</p>
                  <p className="text-xs text-muted-foreground">{identidade.email ?? 'Sem e-mail'}</p>
                </TableCell>
                <TableCell>
                  {papeis.length === 0 ? (
                    <Badge variant="destructive">Sem papel</Badge>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {papeis.map((papel) => (
                        <Badge key={papel} variant="subtle">{ROTULO_DE_PAPEL[papel] ?? papel}</Badge>
                      ))}
                    </div>
                  )}
                  {divergente && (
                    <p className="mt-1 text-xs text-destructive">
                      Telas antigas mostram "{ROTULO_DE_PAPEL[identidade.profile_role_cached ?? ''] ?? identidade.profile_role_cached}"
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-right">{permissoes}</TableCell>
                <TableCell>
                  {identidade.last_sign_in_at
                    ? formatarDataHora(identidade.last_sign_in_at)
                    : <span className="text-muted-foreground">Nunca entrou</span>}
                </TableCell>
                <TableCell><Situacao identidade={identidade} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
