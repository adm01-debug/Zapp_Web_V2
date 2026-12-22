/**
 * Aba Eventos — operação da malha de eventos entre sistemas.
 *
 * O que ela resolve: a malha publica (outbox → entregas → destino) e recebe
 * (inbox) eventos desde 19/12/2026 e não tinha tela nenhuma. Fila parada,
 * entrega morta, evento sem destino e sinal "pode fechar" que não virou evento
 * só apareciam para quem abrisse o SQL do banco — e as rotinas de conserto
 * existiam, mas só para `service_role`.
 *
 * Quem pode: só administrador. Cada RPC chama `eventos_painel_guarda()` no
 * banco; a tela não decide permissão, só mostra o que a RPC devolve.
 */
import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, RotateCcw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useMalhaDeEventos, type EntregaDeEvento } from '@/hooks/admin/useMalhaDeEventos';

const formatador = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function quando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? 'Data indisponível' : formatador.format(data);
}

/** Status das entregas (`outbox_entregas.status`). Valor fora da lista nunca é ecoado cru. */
const STATUS_ENTREGA: Record<string, { texto: string; variante: BadgeProps['variant'] }> = {
  pendente: { texto: 'Na fila', variante: 'info' },
  enviando: { texto: 'Enviando', variante: 'info' },
  erro: { texto: 'Com erro', variante: 'destructive' },
  morto: { texto: 'Desistiu', variante: 'destructive' },
  entregue: { texto: 'Entregue', variante: 'success' },
};

function rotuloEntrega(status: string) {
  return STATUS_ENTREGA[status] ?? { texto: 'Desconhecido', variante: 'subtle' as const };
}

function Indicador({ titulo, valor, testId, alerta }: { titulo: string; valor: string | number; testId: string; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p data-testid={testId} className={alerta ? 'mt-1 text-xl font-semibold text-destructive' : 'mt-1 text-xl font-semibold text-foreground'}>
        {valor}
      </p>
    </div>
  );
}

function Vazio({ texto, testId }: { texto: string; testId: string }) {
  return (
    <TableRow>
      <TableCell colSpan={7}>
        <p data-testid={testId} className="py-8 text-center text-muted-foreground">{texto}</p>
      </TableCell>
    </TableRow>
  );
}

export function EventosTab() {
  const {
    fila, entregas, entradas, falhas, sinais, resumo,
    carregando, erro, executando,
    recarregar, reenfileirar, reprocessarEntrada, republicarSemDestino, reenviarJanela,
  } = useMalhaDeEventos(true);

  const [confirmacao, setConfirmacao] = useState<EntregaDeEvento | null>(null);
  const [janelaDestino, setJanelaDestino] = useState('');
  const [janelaDe, setJanelaDe] = useState('');
  const [janelaAte, setJanelaAte] = useState('');
  const [confirmarJanela, setConfirmarJanela] = useState(false);

  // Só vale republicar o que hoje tem destino ativo: a rotina do banco ignora o resto.
  const republicaveis = useMemo(
    () => falhas.filter((f) => f.motivo === 'sem_destino' && !f.republicado_em && f.tem_destino).length,
    [falhas],
  );

  const janelaCompleta = janelaDestino.trim() !== '' && janelaDe !== '' && janelaAte !== '';

  if (erro) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center" data-testid="eventos-erro">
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
        <p>Lendo a malha de eventos…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Eventos que o Zapp publica para outros sistemas e os que recebe deles.
        </p>
        <Button variant="outline" size="sm" onClick={() => void recarregar()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Atualizar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Indicador titulo="Na fila" valor={resumo.pendentes} testId="eventos-pendentes" />
        <Indicador titulo="Com erro" valor={resumo.comErro} testId="eventos-com-erro" alerta={resumo.comErro > 0} />
        <Indicador titulo="Desistiu" valor={resumo.mortos} testId="eventos-mortos" alerta={resumo.mortos > 0} />
        <Indicador titulo="Sem destino" valor={resumo.semDestino} testId="eventos-sem-destino" alerta={resumo.semDestino > 0} />
        <Indicador titulo="Espera máxima" valor={`${Math.round(resumo.idadeMaxMinutos)} min`} testId="eventos-idade" alerta={resumo.idadeMaxMinutos > 60} />
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Destinos</CardTitle></CardHeader>
        <CardContent>
          {fila.length === 0 ? (
            <p data-testid="eventos-sem-destinos" className="py-6 text-center text-muted-foreground">
              Nenhum destino cadastrado: nada é publicado para fora.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {fila.map((f) => (
                <li key={f.destino} className="rounded-md border border-border px-3 py-2 text-sm">
                  <span className="font-medium">{f.destino}</span>{' '}
                  <Badge variant={f.ativo === false ? 'destructive' : 'subtle'}>{f.ativo === false ? 'Desligado' : 'Ligado'}</Badge>{' '}
                  <span className="text-muted-foreground">
                    {f.pendentes} na fila · {f.com_erro} com erro · {f.mortos} desistiu
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="entregas">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="entregas">Entregas ({entregas.length})</TabsTrigger>
          <TabsTrigger value="entradas">Recebidos ({entradas.length})</TabsTrigger>
          <TabsTrigger value="falhas">Falhas ({falhas.length})</TabsTrigger>
          <TabsTrigger value="sinais">Pode fechar ({sinais.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="entregas" className="mt-4 space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Destino</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Tentativas</TableHead>
                <TableHead>Próxima</TableHead>
                <TableHead>Último erro</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entregas.length === 0 ? (
                <Vazio testId="eventos-entregas-vazio" texto="Nenhuma entrega pendente: tudo o que saiu foi entregue." />
              ) : (
                entregas.map((e) => {
                  const rotulo = rotuloEntrega(e.status);
                  const chave = `reenfileirar:${e.evento_id}:${e.destino}`;
                  const podeReenfileirar = e.status === 'erro' || e.status === 'morto';
                  return (
                    <TableRow key={`${e.evento_id}:${e.destino}`}>
                      <TableCell className="font-mono text-xs">{e.tipo ?? '—'}</TableCell>
                      <TableCell>{e.destino}</TableCell>
                      <TableCell><Badge variant={rotulo.variante}>{rotulo.texto}</Badge></TableCell>
                      <TableCell>{e.tentativas}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{quando(e.proxima_tentativa_em)}</TableCell>
                      <TableCell className="max-w-[18rem] truncate text-sm text-muted-foreground" title={e.ultimo_erro ?? undefined}>
                        {e.ultimo_erro ?? '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!podeReenfileirar || executando !== null}
                          onClick={() => setConfirmacao(e)}
                        >
                          {executando === chave ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                          <span className="ml-2">Reenfileirar</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Reenviar uma janela já entregue</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Usar só quando o outro sistema perdeu o que já havia recebido. A janela é de no máximo 24 horas,
                e o destino pode receber o mesmo evento outra vez.
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="eventos-janela-destino">Destino</Label>
                  <Input id="eventos-janela-destino" value={janelaDestino} onChange={(ev) => setJanelaDestino(ev.target.value)} placeholder="nome do destino" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eventos-janela-de">De</Label>
                  <Input id="eventos-janela-de" type="datetime-local" value={janelaDe} onChange={(ev) => setJanelaDe(ev.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eventos-janela-ate">Até</Label>
                  <Input id="eventos-janela-ate" type="datetime-local" value={janelaAte} onChange={(ev) => setJanelaAte(ev.target.value)} />
                </div>
              </div>
              <Button variant="outline" disabled={!janelaCompleta || executando !== null} onClick={() => setConfirmarJanela(true)}>
                <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Reenviar janela
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="entradas" className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Aconteceu</TableHead>
                <TableHead>Recebido</TableHead>
                <TableHead>Processado</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entradas.length === 0 ? (
                <Vazio testId="eventos-entradas-vazio" texto="Nenhum evento recebido de outro sistema." />
              ) : (
                entradas.map((e) => (
                  <TableRow key={e.evento_id}>
                    <TableCell className="font-mono text-xs">{e.tipo ?? '—'}</TableCell>
                    <TableCell>{e.origem ?? '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(e.ocorrido_em)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(e.recebido_em)}</TableCell>
                    <TableCell>
                      {e.processado_em
                        ? <Badge variant="success">{quando(e.processado_em)}</Badge>
                        : <Badge variant="info">Na espera</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!e.processado_em || executando !== null}
                        onClick={() => void reprocessarEntrada(e.evento_id)}
                      >
                        {executando === `reprocessar:${e.evento_id}` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                        <span className="ml-2">Processar de novo</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="falhas" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {republicaveis > 0
                ? `${republicaveis} evento(s) falharam por falta de destino e hoje já têm um destino ligado.`
                : 'Nenhuma falha por falta de destino com destino ligado hoje.'}
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={republicaveis === 0 || executando !== null}
              onClick={() => void republicarSemDestino(null)}
            >
              {executando === 'republicar:*' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
              <span className="ml-2">Republicar sem destino</span>
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Tem destino hoje</TableHead>
                <TableHead>Quando</TableHead>
                <TableHead>Republicado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {falhas.length === 0 ? (
                <Vazio testId="eventos-falhas-vazio" texto="Nenhuma falha de publicação registrada." />
              ) : (
                falhas.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-mono text-xs">{f.tipo ?? '—'}</TableCell>
                    <TableCell>{f.origem ?? '—'}</TableCell>
                    <TableCell><Badge variant={f.motivo === 'sem_destino' ? 'destructive' : 'subtle'}>{f.motivo ?? '—'}</Badge></TableCell>
                    <TableCell>{f.tem_destino ? 'Sim' : 'Não'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(f.criado_em)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{f.republicado_em ? quando(f.republicado_em) : '—'}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="sinais" className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Gatilho</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Virou evento</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Quando</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sinais.length === 0 ? (
                <Vazio testId="eventos-sinais-vazio" texto="Nenhum sinal de fechamento registrado." />
              ) : (
                sinais.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.gatilho ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={s.status === 'publicado' ? 'success' : s.status === 'falhou' ? 'destructive' : 'subtle'}>
                        {s.status ?? '—'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{s.motivo ?? '—'}</TableCell>
                    <TableCell>{s.evento_id ? 'Sim' : 'Não'}</TableCell>
                    <TableCell className="font-mono text-xs">{s.telefone_mascarado ?? '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{quando(s.criado_em)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirmacao !== null} onOpenChange={(aberto) => { if (!aberto) setConfirmacao(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reenfileirar esta entrega?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacao
                ? `O evento volta para a fila do destino "${confirmacao.destino}" e será enviado de novo na próxima rodada.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const alvo = confirmacao;
                setConfirmacao(null);
                if (alvo) void reenfileirar(alvo.evento_id, alvo.destino);
              }}
            >
              Reenfileirar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmarJanela} onOpenChange={setConfirmarJanela}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reenviar tudo dessa janela?</AlertDialogTitle>
            <AlertDialogDescription>
              {`As entregas já concluídas de "${janelaDestino}" entre ${janelaDe || '—'} e ${janelaAte || '—'} voltam para a fila. O outro sistema pode receber o mesmo evento outra vez.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmarJanela(false);
                if (janelaCompleta) {
                  void reenviarJanela(janelaDestino.trim(), new Date(janelaDe).toISOString(), new Date(janelaAte).toISOString());
                }
              }}
            >
              Reenviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
