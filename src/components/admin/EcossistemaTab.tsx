/**
 * Aba Ecossistema — quem fala com o Zapp pela porta de mensagens do grupo Promo.
 *
 * O que ela resolve: o Zapp já é a porta de mensagens do ecossistema (projetos se
 * identificam por chave de API e pedem envio; cada pedido vira linha em
 * `external_message_log`), e nada disso tinha tela. Em 17/12/2026: 16 projetos
 * cadastrados, 7 chaves ativas, 19 colaboradores espelhados, 5 grupos e 15 envios,
 * 3 deles com falha — tudo visível só no SQL do banco.
 *
 * Quem pode: admin e supervisor, pela RLS que já existe (`external_*_admin_*` com
 * `is_admin_or_supervisor`). A tela não decide permissão. A chave de API nunca é
 * lida: a consulta não seleciona `api_key_hash`.
 */
import { useMemo, useState } from 'react';
import { AlertCircle, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEcossistemaIntegracoes, type ProjetoDoEcossistema } from '@/hooks/admin/useEcossistemaIntegracoes';

const formatador = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function quando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? 'Data indisponível' : formatador.format(data);
}

function Indicador({ titulo, valor, testId, alerta }: { titulo: string; valor: number; testId: string; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p data-testid={testId} className={alerta && valor > 0 ? 'mt-1 text-xl font-semibold text-destructive' : 'mt-1 text-xl font-semibold text-foreground'}>
        {valor}
      </p>
    </div>
  );
}

/** O que trava o projeto hoje: sem chave ele não consegue nem pedir envio. */
function Situacao({ projeto }: { projeto: ProjetoDoEcossistema }) {
  if (projeto.ativo === null) return <Badge variant="destructive">Sem cadastro</Badge>;
  if (projeto.ativo !== true) return <Badge variant="subtle">Desligado</Badge>;
  if (!projeto.temChaveAtiva) return <Badge variant="destructive">Sem chave</Badge>;
  if (projeto.falhas > 0) return <Badge variant="destructive">{projeto.falhas} falha(s)</Badge>;
  return <Badge variant="success">Em dia</Badge>;
}

export function EcossistemaTab() {
  const { projetos, envios, colaboradores, grupos, resumo, carregando, erro, recarregar } = useEcossistemaIntegracoes(true);
  const [termo, setTermo] = useState('');
  const [soPendencias, setSoPendencias] = useState(false);

  const visiveis = useMemo(() => {
    const busca = termo.trim().toLowerCase();
    return projetos.filter((p) => {
      if (soPendencias && !(p.ativo !== true || !p.temChaveAtiva || p.falhas > 0)) return false;
      if (!busca) return true;
      return `${p.nome ?? ''} ${p.slug}`.toLowerCase().includes(busca);
    });
  }, [projetos, soPendencias, termo]);

  if (erro) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center" data-testid="ecossistema-erro">
          <AlertCircle aria-hidden="true" className="h-8 w-8 text-destructive" />
          <p role="alert" className="text-muted-foreground">{erro}</p>
          <Button variant="outline" onClick={() => void recarregar()}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (carregando) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
        <p>Lendo as integrações do ecossistema…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Sistemas do grupo que pedem envio pelo Zapp, suas chaves e o que já trafegou.
        </p>
        <Button variant="outline" size="sm" onClick={() => void recarregar()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Atualizar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Indicador titulo="Projetos" valor={resumo.projetos} testId="ecossistema-projetos" />
        <Indicador titulo="Ligados" valor={resumo.projetosAtivos} testId="ecossistema-ativos" />
        <Indicador titulo="Ligados sem chave" valor={resumo.ativosSemChave} testId="ecossistema-sem-chave" alerta />
        <Indicador titulo="Colaboradores" valor={resumo.colaboradores} testId="ecossistema-colaboradores" />
        <Indicador titulo="Envios com falha" valor={resumo.falhas} testId="ecossistema-falhas" alerta />
      </div>

      <Tabs defaultValue="projetos">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="projetos">Projetos ({projetos.length})</TabsTrigger>
          <TabsTrigger value="envios">Envios ({envios.length})</TabsTrigger>
          <TabsTrigger value="pessoas">Pessoas e grupos ({colaboradores.length + grupos.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="projetos" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Buscar projeto"
              placeholder="Buscar projeto…"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              className="max-w-xs"
            />
            <Button variant={soPendencias ? 'default' : 'outline'} size="sm" onClick={() => setSoPendencias((v) => !v)}>
              Só com pendência
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Projeto</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Chave</TableHead>
                <TableHead>Pessoas</TableHead>
                <TableHead>Grupos</TableHead>
                <TableHead>Envios</TableHead>
                <TableHead>Último envio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiveis.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <p data-testid="ecossistema-projetos-vazio" className="py-8 text-center text-muted-foreground">
                      {projetos.length === 0 ? 'Nenhum projeto cadastrado na porta de mensagens.' : 'Nenhum projeto com esse filtro.'}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                visiveis.map((p) => (
                  <TableRow key={p.slug}>
                    <TableCell>
                      <span className="font-medium">{p.nome ?? p.slug}</span>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{p.slug}</span>
                    </TableCell>
                    <TableCell><Situacao projeto={p} /></TableCell>
                    <TableCell>
                      {p.temChaveAtiva
                        ? <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> ativa</span>
                        : <span className="text-sm text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell>{p.colaboradoresAtivos}/{p.colaboradores}</TableCell>
                    <TableCell>{p.grupos}</TableCell>
                    <TableCell>{p.enviados}{p.falhas > 0 ? ` (+${p.falhas} falha)` : ''}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(p.ultimoEnvio)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="envios" className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Projeto</TableHead>
                <TableHead>Público</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Erro</TableHead>
                <TableHead>Pedido</TableHead>
                <TableHead>Concluído</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {envios.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <p data-testid="ecossistema-envios-vazio" className="py-8 text-center text-muted-foreground">
                      Nenhum envio pedido por outro sistema até agora.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                envios.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono text-xs">{e.project ?? '—'}</TableCell>
                    <TableCell>{e.audience ?? '—'}</TableCell>
                    <TableCell>{e.channel ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={e.status === 'sent' ? 'success' : e.status === 'failed' || e.status === 'error' ? 'destructive' : 'subtle'}>
                        {e.status ?? '—'}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[14rem] truncate text-sm text-muted-foreground" title={e.error_code ?? undefined}>
                      {e.error_code ?? '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(e.created_at)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(e.completed_at)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="pessoas" className="mt-4 space-y-6">
          <section aria-labelledby="ecossistema-pessoas-titulo" className="space-y-2">
            <h3 id="ecossistema-pessoas-titulo" className="text-sm font-semibold text-foreground">Colaboradores espelhados</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Projeto</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Atualizado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {colaboradores.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <p data-testid="ecossistema-pessoas-vazio" className="py-8 text-center text-muted-foreground">
                        Nenhum colaborador espelhado: o aviso a pessoa do outro sistema não tem destino.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  colaboradores.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.full_name ?? '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{c.project ?? '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{c.email ?? '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{c.telefone_mascarado ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={c.active === true ? 'success' : 'subtle'}>{c.active === true ? 'Ativo' : 'Inativo'}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{quando(c.updated_at)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>

          <section aria-labelledby="ecossistema-grupos-titulo" className="space-y-2">
            <h3 id="ecossistema-grupos-titulo" className="text-sm font-semibold text-foreground">Grupos de WhatsApp do ecossistema</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Grupo</TableHead>
                  <TableHead>Projeto</TableHead>
                  <TableHead>Chave</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {grupos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <p data-testid="ecossistema-grupos-vazio" className="py-8 text-center text-muted-foreground">
                        Nenhum grupo cadastrado.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  grupos.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell>{g.display_name ?? '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{g.project ?? '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{g.group_key ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={g.active === true ? 'success' : 'subtle'}>{g.active === true ? 'Ativo' : 'Inativo'}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
