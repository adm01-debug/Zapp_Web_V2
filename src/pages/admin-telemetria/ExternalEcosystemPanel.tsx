import { AlertTriangle, CheckCircle2, KeyRound, Network, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useExternalEcosystem } from '@/hooks/admin/useExternalEcosystem';
import { formatTime } from './telemetryUtils';

/**
 * Ecossistema externo: os outros sistemas da casa que mandam mensagem pelo Zapp com chave de
 * API própria (`external_projects`, `external_project_keys`, `external_collaborators`,
 * `external_groups`, `external_message_log`).
 *
 * As cinco tabelas têm policy de admin/supervisor e `GRANT SELECT ... TO authenticated` — foram
 * feitas para gente olhar — e não tinham tela nenhuma. Em produção, 20/12/2026: 16 projetos
 * cadastrados, 7 com chave ativa, 19 colaboradores, 5 grupos, 15 envios (3 falhos).
 *
 * A tela só lê. Chave de API não aparece aqui nem poderia: a tabela guarda só o hash e a
 * policy dá apenas SELECT. Cadastrar projeto, girar chave e ligar/desligar colaborador segue
 * sendo operação de banco, feita pelo dono — o que faltava era enxergar o estado.
 */
export function ExternalEcosystemPanel() {
  const { projetos, falhasRecentes, ativosSemChave, loading, isError, erro, refetch, isRefetching } =
    useExternalEcosystem();

  const estado = loading
    ? 'carregando'
    : isError
      ? 'falha'
      : projetos.length === 0
        ? 'vazio'
        : 'dados';

  return (
    <Card className="border border-border/30 bg-card" data-external-ecosystem={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Sistemas que mandam pelo Zapp</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Projetos da casa que enviam mensagem por chave de API. Projeto ativo sem chave
                ativa não consegue mandar nada — é a primeira linha da tabela.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
            <RefreshCw
              className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'}
              aria-hidden="true"
            />
            Atualizar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Lendo o cadastro dos sistemas…</p>}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">
              {erro ?? 'A leitura do ecossistema externo falhou.'}
            </p>
          </div>
        )}

        {!loading && !isError && projetos.length === 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/30 p-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Nenhum sistema externo cadastrado.
            </p>
          </div>
        )}

        {!loading && !isError && projetos.length > 0 && (
          <>
            {ativosSemChave > 0 && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"
                data-ativos-sem-chave={String(ativosSemChave)}
              >
                <KeyRound className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <p className="text-sm text-foreground">
                  {ativosSemChave === 1
                    ? '1 projeto ativo está sem chave de API: ele não consegue mandar mensagem.'
                    : `${ativosSemChave} projetos ativos estão sem chave de API: eles não conseguem mandar mensagem.`}
                </p>
              </div>
            )}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sistema</TableHead>
                    <TableHead>Chave</TableHead>
                    <TableHead className="text-right">Pessoas</TableHead>
                    <TableHead className="text-right">Grupos</TableHead>
                    <TableHead className="text-right">Enviadas</TableHead>
                    <TableHead className="text-right">Falharam</TableHead>
                    <TableHead>Último envio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projetos.map((projeto) => {
                    const semChave = projeto.ativo && !projeto.temChaveAtiva;
                    return (
                      <TableRow key={projeto.slug} data-sem-chave={semChave ? 'sim' : undefined}>
                        <TableCell>
                          <span className="font-medium">{projeto.nome}</span>
                          {!projeto.ativo && (
                            <Badge variant="outline" className="ml-2 text-xs">
                              desligado
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {projeto.temChaveAtiva ? (
                            <Badge variant="secondary" className="text-xs">
                              ativa
                            </Badge>
                          ) : (
                            <Badge
                              variant={projeto.ativo ? 'destructive' : 'outline'}
                              className="text-xs"
                            >
                              sem chave
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {projeto.colaboradoresAtivos}
                          {projeto.colaboradoresTotal !== projeto.colaboradoresAtivos && (
                            <span className="text-muted-foreground">
                              {' '}
                              / {projeto.colaboradoresTotal}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {projeto.gruposAtivos}
                          {projeto.gruposTotal !== projeto.gruposAtivos && (
                            <span className="text-muted-foreground"> / {projeto.gruposTotal}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{projeto.enviosOk}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {projeto.enviosFalhos > 0 ? (
                            <span className="font-medium text-destructive">
                              {projeto.enviosFalhos}
                            </span>
                          ) : (
                            projeto.enviosFalhos
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {projeto.ultimoEnvioEm ? formatTime(projeto.ultimoEnvioEm) : 'nunca'}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {falhasRecentes.length > 0 && (
              <div className="space-y-2" data-falhas-recentes={String(falhasRecentes.length)}>
                <p className="text-xs font-medium text-muted-foreground">
                  Envios que falharam (mais recentes primeiro)
                </p>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sistema</TableHead>
                        <TableHead>Destino</TableHead>
                        <TableHead>Canal</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead>Quando</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {falhasRecentes.map((falha) => (
                        <TableRow key={`${falha.id}-${falha.requestId}`}>
                          <TableCell className="text-sm">{falha.projeto}</TableCell>
                          <TableCell className="text-sm">{falha.destino}</TableCell>
                          <TableCell className="text-sm">{falha.canal}</TableCell>
                          <TableCell className="text-sm">
                            {falha.motivo ?? 'sem código de erro'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {falha.criadoEm ? formatTime(falha.criadoEm) : '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
