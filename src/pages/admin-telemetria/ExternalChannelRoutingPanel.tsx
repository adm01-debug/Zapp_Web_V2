import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Plus, RefreshCw, Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useConnectionOptions } from '@/hooks/connections/useConnectionOptions';
import {
  ROTULO_DO_PUBLICO,
  useExternalChannelRouting,
  type PublicoDeRota,
} from '@/hooks/admin/useExternalChannelRouting';
import { formatTime } from './telemetryUtils';

/**
 * Por onde cada sistema externo envia (`external_channel_routing`).
 *
 * A edge `external-send-message` escolhe a instância na ordem instância do destinatário →
 * rota desta tabela → padrão do ambiente, e falha fechada sem as três. A tabela tinha
 * policy de admin para SELECT/INSERT/UPDATE e nenhuma tela: em 21/12/2026 estava com 0
 * linhas em produção, então todo sistema da casa saía pelo padrão do ambiente e trocar
 * isso exigia SQL.
 *
 * Não existe apagar aqui porque a policy não dá DELETE — e nem precisa: desligar a rota
 * devolve o projeto ao padrão do ambiente, que é o efeito que o dono quer.
 */
export function ExternalChannelRoutingPanel() {
  const {
    rotas,
    projetos,
    loading,
    isError,
    erro,
    refetch,
    isRefetching,
    salvarRota,
    salvando,
    alternarRota,
    alternando,
  } = useExternalChannelRouting();
  const conexoes = useConnectionOptions();

  const [formAberto, setFormAberto] = useState(false);
  const [projetoEscolhido, setProjetoEscolhido] = useState('');
  const [publicoEscolhido, setPublicoEscolhido] = useState<PublicoDeRota>('collaborator');
  const [instanciaEscolhida, setInstanciaEscolhida] = useState('');

  /** Instância → nome da conexão, para a tabela não mostrar só o identificador técnico. */
  const nomeDaInstancia = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const conexao of conexoes.data ?? []) {
      if (conexao.instance_id) mapa.set(conexao.instance_id, conexao.name);
    }
    return mapa;
  }, [conexoes.data]);

  const nomeDoProjeto = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const projeto of projetos) mapa.set(projeto.slug, projeto.nome);
    return mapa;
  }, [projetos]);

  const estado = loading
    ? 'carregando'
    : isError
      ? 'falha'
      : rotas.length === 0
        ? 'vazio'
        : 'dados';

  function abrirForm() {
    setProjetoEscolhido('');
    setPublicoEscolhido('collaborator');
    setInstanciaEscolhida('');
    setFormAberto(true);
  }

  async function confirmarRota() {
    try {
      await salvarRota({
        projeto: projetoEscolhido,
        publico: publicoEscolhido,
        instancia: instanciaEscolhida,
      });
      toast.success('Rota salva. Os próximos envios desse sistema usam essa conexão.');
      setFormAberto(false);
    } catch (falha) {
      toast.error(falha instanceof Error ? falha.message : 'Não foi possível salvar a rota.');
    }
  }

  async function mudarEstadoDaRota(id: string, ativo: boolean) {
    try {
      await alternarRota({ id, ativo });
      toast.success(
        ativo
          ? 'Rota religada.'
          : 'Rota desligada: esse sistema volta a enviar pela conexão padrão do ambiente.',
      );
    } catch (falha) {
      toast.error(falha instanceof Error ? falha.message : 'Não foi possível mudar a rota.');
    }
  }

  return (
    <Card className="border border-border/30 bg-card" data-external-routing={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Route className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Por onde cada sistema envia</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Conexão que cada sistema externo usa para falar com pessoa e com grupo. Sem rota,
                o sistema sai pela conexão padrão do ambiente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
              <RefreshCw
                className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'}
                aria-hidden="true"
              />
              Atualizar
            </Button>
            <Button size="sm" onClick={abrirForm} disabled={loading || isError}>
              <Plus className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Nova rota
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Lendo as rotas…</p>}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">{erro ?? 'A leitura das rotas falhou.'}</p>
          </div>
        )}

        {!loading && !isError && rotas.length === 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/30 p-3">
            <Route className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Nenhuma rota cadastrada: todos os sistemas externos enviam pela conexão padrão do
              ambiente.
            </p>
          </div>
        )}

        {!loading && !isError && rotas.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sistema</TableHead>
                  <TableHead>Fala com</TableHead>
                  <TableHead>Conexão</TableHead>
                  <TableHead>Última mudança</TableHead>
                  <TableHead className="text-right">Valendo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rotas.map((rota) => (
                  <TableRow key={rota.id} data-rota-ativa={rota.ativo ? 'sim' : 'nao'}>
                    <TableCell className="font-medium">
                      {nomeDoProjeto.get(rota.projeto) ?? rota.projeto}
                    </TableCell>
                    <TableCell className="text-sm">{ROTULO_DO_PUBLICO[rota.publico]}</TableCell>
                    <TableCell className="text-sm">
                      {nomeDaInstancia.get(rota.instancia) ?? rota.instancia}
                      {!nomeDaInstancia.has(rota.instancia) && (
                        <Badge variant="outline" className="ml-2 text-xs">
                          conexão não cadastrada
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {rota.atualizadoEm ? formatTime(rota.atualizadoEm) : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Switch
                        checked={rota.ativo}
                        disabled={alternando}
                        onCheckedChange={(valor) => void mudarEstadoDaRota(rota.id, valor)}
                        aria-label={`Rota de ${nomeDoProjeto.get(rota.projeto) ?? rota.projeto} para ${ROTULO_DO_PUBLICO[rota.publico]}`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova rota de envio</DialogTitle>
            <DialogDescription>
              Cada sistema tem no máximo uma rota para pessoa e uma para grupo. Salvar de novo o
              mesmo par troca a conexão e religa a rota.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rota-sistema">Sistema</Label>
              <Select value={projetoEscolhido} onValueChange={setProjetoEscolhido}>
                <SelectTrigger id="rota-sistema">
                  <SelectValue placeholder="Escolha o sistema" />
                </SelectTrigger>
                <SelectContent>
                  {projetos.map((projeto) => (
                    <SelectItem key={projeto.slug} value={projeto.slug}>
                      {projeto.nome}
                      {!projeto.ativo ? ' (desligado)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rota-publico">Fala com</Label>
              <Select
                value={publicoEscolhido}
                onValueChange={(valor) => setPublicoEscolhido(valor as PublicoDeRota)}
              >
                <SelectTrigger id="rota-publico">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="collaborator">{ROTULO_DO_PUBLICO.collaborator}</SelectItem>
                  <SelectItem value="group">{ROTULO_DO_PUBLICO.group}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rota-conexao">Conexão que envia</Label>
              <Select value={instanciaEscolhida} onValueChange={setInstanciaEscolhida}>
                <SelectTrigger id="rota-conexao">
                  <SelectValue placeholder="Escolha a conexão" />
                </SelectTrigger>
                <SelectContent>
                  {(conexoes.data ?? [])
                    .filter((conexao) => conexao.instance_id)
                    .map((conexao) => (
                      <SelectItem key={conexao.id} value={conexao.instance_id as string}>
                        {conexao.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {conexoes.isError && (
                <p className="text-xs text-destructive">
                  Não foi possível ler as conexões do WhatsApp.
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button
              onClick={() => void confirmarRota()}
              disabled={salvando || !projetoEscolhido || !instanciaEscolhida}
            >
              {salvando ? 'Salvando…' : 'Salvar rota'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
