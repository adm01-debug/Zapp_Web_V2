import { useState } from 'react';
import { AlertTriangle, Eraser, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLimpezaSeguranca } from '@/hooks/security/useLimpezaSeguranca';

/**
 * Painel "Limpar registros antigos de segurança": aciona a edge
 * `cleanup-rate-limit-logs`, que existia deployada e sem nenhuma tela — só um cron
 * externo conseguia rodar, e ninguém via o que ela apagou.
 *
 * A limpeza APAGA dado, então pede confirmação e diz, antes de sair, exatamente o
 * que sai e o que nunca é tocado (bloqueio permanente de IP).
 */
export function SecurityCleanupPanel() {
  const { limpar, rodando, resultado, erro } = useLimpezaSeguranca();
  const [confirmando, setConfirmando] = useState(false);

  const estado = rodando ? 'rodando' : erro ? 'falha' : resultado ? 'feito' : 'vazio';

  const executar = async () => {
    setConfirmando(false);
    await limpar();
  };

  return (
    <Card className="border border-border/30" data-limpeza-seguranca={estado}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eraser className="h-5 w-5 text-primary" />
          Limpar registros antigos de segurança
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Apaga de uma vez, sem escolher período:</p>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>registros de tentativas de acesso com mais de 7 dias;</li>
            <li>bloqueios temporários de IP que já venceram;</li>
            <li>alertas de segurança já resolvidos com mais de 30 dias.</li>
          </ul>
          <p className="pt-1 font-medium text-foreground">
            Bloqueio permanente de IP e alerta ainda aberto não são tocados.
          </p>
        </div>

        {!confirmando ? (
          <Button variant="outline" onClick={() => setConfirmando(true)} disabled={rodando}>
            {rodando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eraser className="mr-2 h-4 w-4" />}
            Limpar registros antigos
          </Button>
        ) : (
          <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
            <p className="text-sm font-medium text-destructive">
              Isso apaga os registros antigos de forma definitiva, não tem desfazer. Confirma?
            </p>
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" onClick={() => void executar()}>
                Confirmar limpeza
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmando(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {erro && (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {erro}
          </p>
        )}

        {resultado && !erro && (
          <div role="status" className="space-y-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-border/30 p-3">
                <p className="text-xs text-muted-foreground">Tentativas de acesso apagadas</p>
                <p className="text-lg font-semibold tabular-nums">{resultado.logsApagados.toLocaleString('pt-BR')}</p>
              </div>
              <div className="rounded-md border border-border/30 p-3">
                <p className="text-xs text-muted-foreground">Bloqueios vencidos liberados</p>
                <p className="text-lg font-semibold tabular-nums">{resultado.bloqueiosLiberados.toLocaleString('pt-BR')}</p>
              </div>
              <div className="rounded-md border border-border/30 p-3">
                <p className="text-xs text-muted-foreground">Alertas resolvidos apagados</p>
                <p className="text-lg font-semibold tabular-nums">{resultado.alertasApagados.toLocaleString('pt-BR')}</p>
              </div>
            </div>
            {resultado.quando && (
              <p className="text-xs text-muted-foreground">
                Rodou em {new Date(resultado.quando).toLocaleString('pt-BR')}.
              </p>
            )}
            {resultado.logsApagados === 0 && resultado.bloqueiosLiberados === 0 && resultado.alertasApagados === 0 && (
              <p className="text-sm text-muted-foreground">Não havia nada antigo para apagar.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
