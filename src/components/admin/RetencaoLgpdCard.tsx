import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRetencaoLgpd } from './useRetencaoLgpd';
import type { TarefaAgendada } from './useTarefasAgendadas';

// Jobs de `lgpd_purge_por_prazo()` (migration 20261128190000). Desligados por
// decisão do dono em 06/12/2026 (migration 20261204190000).
const JOBS_EXPURGO_POR_PRAZO = ['lgpd-purge-mensagens', 'lgpd-anonimiza-contatos', 'lgpd-purge-logs-90d'];

// 36500 dias (100 anos) é o "para sempre" gravado em `talkx_settings`.
const DIAS_PARA_SEMPRE = 36500;

function descreverPrazo(dias: number | null): string {
  if (dias === null) return 'Prazo não configurado';
  return dias >= DIAS_PARA_SEMPRE ? 'Guardado para sempre' : `${dias} dias`;
}

/**
 * Status somente leitura do expurgo LGPD por prazo. Sem botão e sem interruptor:
 * religar exige nova decisão do dono, e a função do banco só aceita `service_role`.
 * Recebe a lista de tarefas já carregada pela aba para não consultar o cron de novo.
 */
export function RetencaoLgpdCard({ tarefas }: { tarefas: TarefaAgendada[] }) {
  const { retencao, carregando, erro } = useRetencaoLgpd();

  const jobsAtivos = tarefas.filter((t) => t.active && JOBS_EXPURGO_POR_PRAZO.includes(t.jobname));
  const prazos = retencao ? [retencao.diasContatos, retencao.diasMensagens] : [];
  const prazoCurto = prazos.some((dias) => dias !== null && dias < DIAS_PARA_SEMPRE);
  const ligado = jobsAtivos.length > 0 || prazoCurto;
  const desligado = !ligado && prazos.length === 2 && prazos.every((dias) => dias !== null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" /> Retenção de dados (LGPD)
        </CardTitle>
      </CardHeader>
      <CardContent>
        {carregando ? (
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <p>Carregando retenção de dados…</p>
          </div>
        ) : erro ? (
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-destructive" aria-hidden="true" />
            <p role="alert" className="text-foreground">{erro}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Expurgo por prazo:</span>
              {ligado ? (
                <Badge variant="warning">Ligado</Badge>
              ) : desligado ? (
                <Badge variant="success">Desligado</Badge>
              ) : (
                <Badge variant="subtle">Não confirmado</Badge>
              )}
            </div>
            <dl className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Contatos</dt>
                <dd className="font-medium">{descreverPrazo(retencao?.diasContatos ?? null)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mensagens</dt>
                <dd className="font-medium">{descreverPrazo(retencao?.diasMensagens ?? null)}</dd>
              </div>
            </dl>
            {ligado ? (
              <p className="text-sm text-muted-foreground">
                Há expurgo por prazo ativo, diferente da decisão do dono de 06/12/2026 (histórico guardado para sempre). Avise a equipe técnica.
              </p>
            ) : desligado ? (
              <p className="text-sm text-muted-foreground">
                Histórico guardado para sempre por decisão do dono em 06/12/2026; nenhuma purga automática por prazo está ativa. Religar exige nova decisão.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Não foi possível confirmar os prazos de retenção. Nenhuma purga por prazo aparece na agenda.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
