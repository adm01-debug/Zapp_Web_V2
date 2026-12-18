import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, KeyRound, RefreshCw } from 'lucide-react';
import { useAIProviderCredentialAlert } from '@/hooks/settings/useAIProviderCredentialAlert';
import {
  DIAS_DA_JANELA,
  agruparCredenciaisRecusadas,
} from '@/components/settings/ai-providers/ai-provider-credential-alert';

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

const formatoCurto = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const dia = (iso: string) => formatoCurto.format(new Date(iso));

export function AIProviderCredentialAlert() {
  const { linhas, isLoading, isError, refetch } = useAIProviderCredentialAlert();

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
