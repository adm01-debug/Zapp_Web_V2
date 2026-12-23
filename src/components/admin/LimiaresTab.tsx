/**
 * Aba Limiares — quando o sistema alarma e quanto a IA custa.
 *
 * O que ela resolve: três tabelas de configuração mandavam no alerta e no custo e
 * nenhuma tinha tela (banco oficial, 17/12/2026). `ops_alert_thresholds` (4 sinais)
 * nem era legível pelo app — RLS habilitada sem policy. `ai_alert_thresholds` (3 linhas)
 * era só leitura. `ai_model_prices` (10 linhas, 5 modelos) tinha INSERT barrado pela RLS,
 * então modelo novo ficava com custo zero no relatório de IA até alguém rodar SQL.
 *
 * Quem pode: ler, admin e supervisor; mudar, só admin — a guarda está nas RPCs
 * (`limiares_painel_guarda`), não nesta tela. Toda mudança fica em `audit_logs`.
 */
import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Loader2, RefreshCw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useLimiaresEAlertas,
  percentualDeConexoes,
  percentualDeDisco,
  sinaisEstourados,
  type LimiarDeIA,
  type LimiarDeOperacao,
} from '@/hooks/admin/useLimiaresEAlertas';

const UNIDADES = ['input_token', 'output_token', 'token', 'character', 'second', 'request'] as const;

const ROTULO_SINAL: Record<string, string> = {
  disco: 'Espaço do banco',
  conexoes: 'Conexões abertas',
  backup: 'Backup (WAL) parado',
  conexao_whatsapp: 'Conexão de WhatsApp caída',
};

const ROTULO_ESCOPO: Record<string, string> = {
  usuario: 'Por usuário',
  departamento: 'Por departamento',
  capacidade: 'Por capacidade',
};

const formatador = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function quando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? 'Data indisponível' : formatador.format(data);
}

function Indicador({ rotulo, valor, detalhe, alerta, testId }: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  alerta?: boolean;
  testId: string;
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{rotulo}</p>
        <p className={`text-2xl font-semibold ${alerta ? 'text-destructive' : 'text-foreground'}`} data-testid={testId}>{valor}</p>
        {detalhe && <p className="text-xs text-muted-foreground mt-1">{detalhe}</p>}
      </CardContent>
    </Card>
  );
}

/** Uma linha de limiar de operação, com o número e o liga/desliga ainda não salvos. */
function LinhaOps({ limiar, podeEditar, salvando, onSalvar, estourado }: {
  limiar: LimiarDeOperacao;
  podeEditar: boolean;
  salvando: boolean;
  estourado: boolean;
  onSalvar: (valor: number, habilitado: boolean) => void;
}) {
  const [valor, setValor] = useState(String(limiar.limiar));
  const [ligado, setLigado] = useState(limiar.habilitado);
  const numero = Number(valor);
  const invalido = !Number.isFinite(numero) || numero < 0;
  const mudou = numero !== limiar.limiar || ligado !== limiar.habilitado;

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{ROTULO_SINAL[limiar.sinal] ?? limiar.sinal}</div>
        <div className="text-xs text-muted-foreground">{limiar.descricao ?? limiar.sinal}</div>
      </TableCell>
      <TableCell className="w-40">
        <div className="flex items-center gap-2">
          <Input
            aria-label={`Limiar de ${ROTULO_SINAL[limiar.sinal] ?? limiar.sinal}`}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            disabled={!podeEditar}
            className="h-8 w-24"
            inputMode="decimal"
          />
          <span className="text-xs text-muted-foreground">{limiar.unidade ?? ''}</span>
        </div>
      </TableCell>
      <TableCell className="w-24">
        <Switch
          aria-label={`Alerta de ${ROTULO_SINAL[limiar.sinal] ?? limiar.sinal} ligado`}
          checked={ligado}
          onCheckedChange={setLigado}
          disabled={!podeEditar}
        />
      </TableCell>
      <TableCell className="w-28">
        {estourado
          ? <Badge variant="destructive">Acima do limiar</Badge>
          : <Badge variant="outline">Dentro</Badge>}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground w-36">{quando(limiar.atualizado_em)}</TableCell>
      <TableCell className="w-28">
        {podeEditar && (
          <Button
            size="sm"
            variant="outline"
            disabled={!mudou || invalido || salvando}
            onClick={() => onSalvar(numero, ligado)}
          >
            {salvando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span className="ml-1">Salvar</span>
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Uma linha de limiar de IA: limiar + mínimo de amostras + liga/desliga. */
function LinhaIA({ limiar, podeEditar, salvando, onSalvar }: {
  limiar: LimiarDeIA;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (valor: number, minSamples: number, habilitado: boolean) => void;
}) {
  const [valor, setValor] = useState(String(limiar.limiar));
  const [amostras, setAmostras] = useState(String(limiar.min_samples));
  const [ligado, setLigado] = useState(limiar.habilitado);
  const numero = Number(valor);
  const minimo = Number(amostras);
  const invalido = !Number.isFinite(numero) || numero <= 0 || !Number.isInteger(minimo) || minimo <= 0;
  const mudou = numero !== limiar.limiar || minimo !== limiar.min_samples || ligado !== limiar.habilitado;
  const nome = `${ROTULO_ESCOPO[limiar.escopo] ?? limiar.escopo} — ${limiar.sinal}`;

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{nome}</div>
        <div className="text-xs text-muted-foreground">alvo: {limiar.alvo_id}</div>
      </TableCell>
      <TableCell className="w-36">
        <Input
          aria-label={`Limiar de ${nome}`}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          disabled={!podeEditar}
          className="h-8 w-28"
          inputMode="decimal"
        />
      </TableCell>
      <TableCell className="w-28">
        <Input
          aria-label={`Mínimo de amostras de ${nome}`}
          value={amostras}
          onChange={(e) => setAmostras(e.target.value)}
          disabled={!podeEditar}
          className="h-8 w-20"
          inputMode="numeric"
        />
      </TableCell>
      <TableCell className="w-24">
        <Switch
          aria-label={`Alerta de ${nome} ligado`}
          checked={ligado}
          onCheckedChange={setLigado}
          disabled={!podeEditar}
        />
      </TableCell>
      <TableCell className="text-xs text-muted-foreground w-44">
        {quando(limiar.atualizado_em)}
        {limiar.atualizado_por && <div>por {limiar.atualizado_por}</div>}
      </TableCell>
      <TableCell className="w-28">
        {podeEditar && (
          <Button
            size="sm"
            variant="outline"
            disabled={!mudou || invalido || salvando}
            onClick={() => onSalvar(numero, minimo, ligado)}
          >
            {salvando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span className="ml-1">Salvar</span>
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

export function LimiaresTab({ podeEditar }: { podeEditar: boolean }) {
  const {
    limiaresIA, limiaresOps, precos, saude,
    carregando, erro, atualizando, executando,
    recarregar, salvarLimiarOps, salvarLimiarIA, registrarPreco, checarAlertasAgora,
  } = useLimiaresEAlertas(true);

  const [modelo, setModelo] = useState('');
  const [unidade, setUnidade] = useState<string>('input_token');
  const [preco, setPreco] = useState('');
  const [fonte, setFonte] = useState('internal');

  const estourados = useMemo(() => sinaisEstourados(limiaresOps, saude), [limiaresOps, saude]);
  const disco = percentualDeDisco(saude);
  const conexoes = percentualDeConexoes(saude);
  const precoNumero = Number(preco);
  const precoInvalido = !Number.isFinite(precoNumero) || precoNumero < 0 || modelo.trim() === '';

  if (carregando) {
    return <div className="flex items-center gap-2 text-muted-foreground p-6"><Loader2 className="w-4 h-4 animate-spin" /> Lendo limiares…</div>;
  }

  if (erro) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-3">
          <div className="flex items-center gap-2 text-destructive"><AlertTriangle className="w-4 h-4" /> {erro}</div>
          <Button variant="outline" size="sm" onClick={() => void recarregar()}>Tentar de novo</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Limiar manda em quando o sistema abre alerta; preço manda no custo que aparece no relatório de IA.
        </p>
        <div className="flex items-center gap-2">
          {podeEditar && (
            <Button
              size="sm"
              variant="outline"
              disabled={executando === 'ops:checar'}
              onClick={() => void checarAlertasAgora()}
            >
              {executando === 'ops:checar'
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Activity className="w-3.5 h-3.5" />}
              <span className="ml-1">Checar alertas agora</span>
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={atualizando} onClick={() => void recarregar()}>
            <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? 'animate-spin' : ''}`} />
            <span className="ml-1">Atualizar</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Indicador
          rotulo="Espaço do banco"
          valor={disco === null ? '—' : `${disco}%`}
          detalhe={saude ? `${Math.round(saude.discoBytes / 1048576)} MB de ${Math.round(saude.discoLimite / 1048576)} MB` : undefined}
          alerta={estourados.includes('disco')}
          testId="limiares-disco"
        />
        <Indicador
          rotulo="Conexões abertas"
          valor={conexoes === null ? '—' : `${conexoes}%`}
          detalhe={saude && saude.conexoes !== null ? `${saude.conexoes} de ${saude.maxConexoes}` : 'sem leitura'}
          alerta={estourados.includes('conexoes')}
          testId="limiares-conexoes"
        />
        <Indicador
          rotulo="Backup (WAL)"
          valor={saude?.minutosSemWal === null || saude === null ? '—' : `${saude.minutosSemWal} min`}
          detalhe="desde o último arquivamento"
          alerta={estourados.includes('backup')}
          testId="limiares-backup"
        />
        <Indicador
          rotulo="WhatsApp caído"
          valor={saude ? String(saude.whatsappCaido) : '—'}
          detalhe="amostras seguidas na última hora"
          alerta={estourados.includes('conexao_whatsapp')}
          testId="limiares-whatsapp"
        />
      </div>

      <Tabs defaultValue="operacao">
        <TabsList>
          <TabsTrigger value="operacao">Operação ({limiaresOps.length})</TabsTrigger>
          <TabsTrigger value="ia">IA ({limiaresIA.length})</TabsTrigger>
          <TabsTrigger value="precos">Preços ({precos.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="operacao" className="space-y-2">
          <p className="text-xs text-muted-foreground">
            O monitor compara o valor medido com estes limiares e abre ou fecha alerta na Sala de Crise.
          </p>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sinal</TableHead>
                    <TableHead>Limiar</TableHead>
                    <TableHead>Ligado</TableHead>
                    <TableHead>Agora</TableHead>
                    <TableHead>Alterado em</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {limiaresOps.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">Nenhum limiar de operação cadastrado.</TableCell></TableRow>
                  ) : limiaresOps.map((l) => (
                    <LinhaOps
                      key={l.sinal}
                      limiar={l}
                      podeEditar={podeEditar}
                      salvando={executando === `ops:${l.sinal}`}
                      estourado={estourados.includes(l.sinal)}
                      onSalvar={(valor, ligado) => void salvarLimiarOps(l.sinal, valor, ligado)}
                    />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ia" className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Gasto em micro-dólares por janela e erros por capacidade: o incidente só abre depois do mínimo de amostras.
          </p>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Limiar</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Mín. amostras</TableHead>
                    <TableHead>Ligado</TableHead>
                    <TableHead>Alterado</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {limiaresIA.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">Nenhum limiar de IA cadastrado.</TableCell></TableRow>
                  ) : limiaresIA.map((l) => (
                    <LinhaIA
                      key={`${l.escopo}:${l.alvo_id}:${l.sinal}`}
                      limiar={l}
                      podeEditar={podeEditar}
                      salvando={executando === `ia:${l.escopo}:${l.sinal}:${l.alvo_id}`}
                      onSalvar={(valor, minimo, ligado) => void salvarLimiarIA(l.escopo, l.sinal, valor, minimo, ligado, l.alvo_id)}
                    />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="precos" className="space-y-3">
          {podeEditar && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Registrar preço vigente</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  O preço novo vale a partir de agora e fecha a janela anterior do mesmo modelo e unidade.
                  Sem preço cadastrado, o relatório de IA soma custo zero para o modelo.
                </p>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label htmlFor="preco-modelo" className="text-xs">Modelo</Label>
                    <Input id="preco-modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder="google/gemini-3.8-flash" className="h-8" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="preco-unidade" className="text-xs">Unidade</Label>
                    <select
                      id="preco-unidade"
                      value={unidade}
                      onChange={(e) => setUnidade(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="preco-valor" className="text-xs">Preço por unidade (USD)</Label>
                    <Input id="preco-valor" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="0.0000025" className="h-8" inputMode="decimal" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="preco-fonte" className="text-xs">Fonte</Label>
                    <select
                      id="preco-fonte"
                      value={fonte}
                      onChange={(e) => setFonte(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="internal">interna</option>
                      <option value="provider_statement">fatura do provedor</option>
                    </select>
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={precoInvalido || executando === `preco:${modelo.trim()}:${unidade}`}
                  onClick={async () => {
                    const ok = await registrarPreco(modelo.trim(), unidade, precoNumero, 'USD', fonte, null);
                    if (ok) { setModelo(''); setPreco(''); }
                  }}
                >
                  {executando === `preco:${modelo.trim()}:${unidade}`
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <Save className="w-3.5 h-3.5" />}
                  <span className="ml-1">Registrar preço</span>
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Modelo</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead>Preço</TableHead>
                    <TableHead>Fonte</TableHead>
                    <TableHead>Vigência</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {precos.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Nenhum preço cadastrado.</TableCell></TableRow>
                  ) : precos.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">
                        {p.modelo}
                        {p.provedor && <div className="text-xs text-muted-foreground">{p.provedor}</div>}
                      </TableCell>
                      <TableCell className="text-xs">{p.unidade}</TableCell>
                      <TableCell className="text-xs">{p.preco.toFixed(8)} {p.moeda}</TableCell>
                      <TableCell className="text-xs">{p.fonte === 'provider_statement' ? 'fatura do provedor' : 'interna'}</TableCell>
                      <TableCell className="text-xs">
                        {p.vigencia_ate
                          ? <span className="text-muted-foreground">até {quando(p.vigencia_ate)}</span>
                          : <Badge variant="outline">vigente</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
