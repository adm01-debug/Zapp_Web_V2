import { QueryClientContext, useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, KeyRound, RefreshCw } from 'lucide-react';

/**
 * Alerta de credencial RECUSADA por provedor de IA.
 *
 * Motivo medido em produção (13/12/2026): `ai-transcribe-audio` acumulou 7.241
 * chamadas com 100% de erro — 4.333 `elevenlabs_http_401` e 2.908
 * `openrouter_http_401` — e nenhuma transcrição concluída. O painel de saúde
 * (`AIProviderHealthPanel`) mede taxa, latência e volume numa janela de 24 h e,
 * com isso, um provedor que recusa a credencial há semanas aparece como "alguns
 * erros" e some no meio da amostra. Credencial recusada é categoria própria:
 * nenhuma chamada vai passar até alguém trocar a chave, e o usuário final só vê
 * a funcionalidade muda (áudio sem transcrição, sem aviso de causa).
 *
 * A janela é de 30 dias e DECLARADA no cabeçalho: o defeito dura semanas, então
 * uma janela curta esconderia exatamente o que este alerta existe para mostrar.
 */
const DIAS_DA_JANELA = 30;

export interface LinhaDeUso {
  function_name: string | null;
  error_message: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface CredencialRecusada {
  chave: string;
  rotulo: string;
  chamadas: number;
  funcoes: string[];
  statusHttp: number[];
  primeiroEm: string;
  ultimoEm: string;
}

/** `http_status` gravado pelo ledger como número ou string; ausente quando o
 *  provedor recusou antes de responder HTTP. */
function statusHttpDa(linha: LinhaDeUso): number | null {
  const bruto = linha.metadata?.['http_status'];
  const numero = typeof bruto === 'number' ? bruto : Number(bruto);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/**
 * Credencial recusada = 401/403, no `http_status` do ledger OU no
 * `error_message` (as funções antigas gravam só o texto, ex.: "HTTP 401").
 * Qualquer outro erro (timeout, 429, 500) é falha operacional e NÃO entra aqui:
 * misturar os dois faria o alerta pedir troca de chave para um problema de rede.
 */
export function ehCredencialRecusada(linha: LinhaDeUso): boolean {
  const status = statusHttpDa(linha);
  if (status === 401 || status === 403) return true;
  return /(^|\D)40[13](\D|$)/.test(linha.error_message ?? '');
}

/**
 * Agrupa por PROVEDOR (não por função): a chave é do provedor, e uma chave
 * recusada derruba todas as funções que a usam de uma vez. Sem `provider` no
 * metadata, o grupo é a própria função — melhor um rótulo impreciso do que
 * esconder a linha.
 */
export function agruparCredenciaisRecusadas(linhas: LinhaDeUso[]): CredencialRecusada[] {
  const grupos = new Map<string, CredencialRecusada>();
  for (const linha of linhas) {
    if (!ehCredencialRecusada(linha)) continue;
    const provedor = typeof linha.metadata?.['provider'] === 'string'
      ? (linha.metadata['provider'] as string)
      : null;
    const chave = provedor ?? linha.function_name ?? 'desconhecido';
    const grupo = grupos.get(chave) ?? {
      chave,
      rotulo: provedor ?? `função ${linha.function_name ?? 'desconhecida'}`,
      chamadas: 0,
      funcoes: [],
      statusHttp: [],
      primeiroEm: linha.created_at,
      ultimoEm: linha.created_at,
    };
    grupo.chamadas += 1;
    if (linha.function_name && !grupo.funcoes.includes(linha.function_name)) {
      grupo.funcoes.push(linha.function_name);
    }
    const status = statusHttpDa(linha);
    if (status !== null && !grupo.statusHttp.includes(status)) grupo.statusHttp.push(status);
    if (linha.created_at < grupo.primeiroEm) grupo.primeiroEm = linha.created_at;
    if (linha.created_at > grupo.ultimoEm) grupo.ultimoEm = linha.created_at;
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.chamadas - a.chamadas);
}

const formatoCurto = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const dia = (iso: string) => formatoCurto.format(new Date(iso));

/**
 * Renderiza o alerta so quando ha QueryClient. `useQuery` lanca
 * "No QueryClient set" mesmo com `enabled:false`, e a tela de provedores e
 * renderizada em testes e previews sem provider.
 */
export function AIProviderCredentialAlert() {
  const temProvider = useContext(QueryClientContext) !== undefined;
  return temProvider ? <AlertaComProvider /> : null;
}

function AlertaComProvider() {
  const desde = new Date(Date.now() - DIAS_DA_JANELA * 24 * 60 * 60 * 1000).toISOString();

  const { data: linhas = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['ai-provider-credential-alert', DIAS_DA_JANELA],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_usage_logs')
        .select('function_name, error_message, metadata, created_at')
        .gte('created_at', desde)
        .or('error_message.ilike.*401*,error_message.ilike.*403*')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as LinhaDeUso[];
    },
    refetchInterval: 5 * 60 * 1000,
  });

  if (isLoading) return null;

  if (isError) {
    return (
      <Card className="border-border/60">
        <CardContent className="p-3 flex items-center gap-2 text-xs text-muted-foreground">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Não foi possível verificar as credenciais dos provedores de IA.</span>
          <Button variant="ghost" size="sm" className="gap-1 ml-auto h-7" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  const recusadas = agruparCredenciaisRecusadas(linhas);
  if (recusadas.length === 0) return null;

  const total = recusadas.reduce((soma, grupo) => soma + grupo.chamadas, 0);

  return (
    <Card className="border-destructive/40 bg-destructive/5" role="alert">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="w-4 h-4 text-destructive" />
          Credencial de provedor de IA recusada
          <Badge variant="outline" className="ml-auto text-xs font-normal">
            {total} chamadas · últimos {DIAS_DA_JANELA} dias
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          O provedor está respondendo <strong>401/403</strong> — a chave configurada não está sendo
          aceita. Enquanto isso, nenhuma chamada desses recursos funciona, e o usuário final vê a
          funcionalidade muda, sem saber o motivo.
        </p>
        <ul className="space-y-2">
          {recusadas.map((grupo) => (
            <li key={grupo.chave} className="rounded-lg border border-destructive/30 bg-background/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium capitalize">{grupo.rotulo}</span>
                {grupo.statusHttp.length > 0 && (
                  <Badge variant="destructive" className="text-xs">
                    HTTP {grupo.statusHttp.join('/')}
                  </Badge>
                )}
                <span className="text-xs text-muted-foreground">
                  {grupo.chamadas} chamadas recusadas · de {dia(grupo.primeiroEm)} a {dia(grupo.ultimoEm)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Recursos afetados: {grupo.funcoes.length > 0 ? grupo.funcoes.join(', ') : '—'}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          A troca da chave é feita no painel do Supabase (Edge Function secrets) e não tem como ser
          feita pelo aplicativo: o valor não trafega pela interface.
        </p>
      </CardContent>
    </Card>
  );
}
