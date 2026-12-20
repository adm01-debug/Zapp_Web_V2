import { AlertTriangle, Gauge, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { textoDoLimiar, useAiAlertThresholds } from '@/hooks/admin/useAiAlertThresholds';

const ROTULO_ESCOPO: Record<string, string> = {
  usuario: 'Por pessoa',
  departamento: 'Por departamento',
  capacidade: 'Por capacidade',
};

const ROTULO_SINAL: Record<string, string> = {
  gasto: 'consumo de tokens',
  erros: 'taxa de erro',
};

/**
 * Régua dos alertas de consumo de IA: a tabela `ai_alert_thresholds`, que decide quando um
 * incidente nasce, tem policy de leitura para admin/supervisor e não tinha tela nenhuma — o
 * painel ao lado mostrava o incidente sem mostrar por que ele apareceu.
 *
 * O aviso de "ligado sem efeito" não é enfeite: `ai_alert_tick` (cron `ia058-alerta-consumo`,
 * a cada 15 min) lê a tabela só para `(usuario, gasto)` e `(capacidade, erros)`. A regra
 * `(departamento, gasto)` está habilitada no banco e nunca é avaliada — quem olhasse só a
 * tabela acharia que o teto por departamento existe.
 *
 * Só leitura: a tabela concede apenas SELECT a `authenticated` (escrita é `service_role`), e
 * botão que só devolve "acesso negado" é pior que botão nenhum.
 */
export function AiAlertThresholdsCard() {
  const { limiares, ligadasSemEfeito, loading, isError, erro, refetch, isRefetching } =
    useAiAlertThresholds();

  const estado = loading
    ? 'carregando'
    : isError
      ? 'falha'
      : limiares.length === 0
        ? 'vazio'
        : 'dados';

  return (
    <Card data-ai-limiares={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Quando o alerta de IA dispara</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                A régua que o robô usa a cada 15 minutos para criar os incidentes da lista
                abaixo.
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
        {loading && (
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">
              {erro ?? 'A leitura dos limiares de alerta falhou.'}
            </p>
          </div>
        )}

        {!loading && !isError && limiares.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum limiar cadastrado: nenhum alerta de consumo vai nascer.
          </p>
        )}

        {!loading && !isError && limiares.length > 0 && (
          <>
            {ligadasSemEfeito > 0 && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"
                data-ligadas-sem-efeito={String(ligadasSemEfeito)}
              >
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
                <p className="text-sm text-foreground">
                  {ligadasSemEfeito === 1
                    ? '1 regra está ligada mas o robô não a avalia: ela nunca vai gerar alerta.'
                    : `${ligadasSemEfeito} regras estão ligadas mas o robô não as avalia: elas nunca vão gerar alerta.`}
                </p>
              </div>
            )}

            <ul className="space-y-2">
              {limiares.map((limiar) => {
                const chave = `${limiar.escopo}-${limiar.sinal}-${limiar.alvoId}`;
                const ligadaSemEfeito = limiar.habilitado && !limiar.avaliadoPeloTick;
                return (
                  <li
                    key={chave}
                    className="rounded-md border p-3"
                    data-limiar={chave}
                    data-sem-efeito={ligadaSemEfeito ? 'sim' : undefined}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-sm font-medium">
                          {ROTULO_ESCOPO[limiar.escopo] ?? limiar.escopo}
                          {' · '}
                          {ROTULO_SINAL[limiar.sinal] ?? limiar.sinal}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Alerta acima de {textoDoLimiar(limiar)}, a partir de {limiar.minSamples}{' '}
                          {limiar.minSamples === 1 ? 'chamada' : 'chamadas'}
                          {limiar.alvoId !== '*' && ` · alvo ${limiar.alvoId}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!limiar.habilitado && (
                          <Badge variant="outline" className="text-xs">
                            desligada
                          </Badge>
                        )}
                        {ligadaSemEfeito && (
                          <Badge variant="destructive" className="text-xs">
                            sem efeito
                          </Badge>
                        )}
                        {limiar.habilitado && limiar.avaliadoPeloTick && (
                          <Badge variant="secondary" className="text-xs">
                            valendo
                          </Badge>
                        )}
                      </div>
                    </div>
                    {/* O porquê muda a decisão do dono: cadastrar departamento, apagar a
                        regra ou pedir conserto. Sem isso, "sem efeito" vira enigma. */}
                    {ligadaSemEfeito && limiar.motivoSemEfeito && (
                      <p className="text-xs text-destructive mt-2" data-motivo-sem-efeito={chave}>
                        {limiar.motivoSemEfeito}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
