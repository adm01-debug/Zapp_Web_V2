// talkxCronRuns.ts — regra pura do painel "Motor do Talk X" (Configurações do Talk X).
//
// O motor do Talk X depende de um job do pg_cron (`talkx-scheduler-1min`) que dispara o
// tick a cada minuto. Se esse job parar, nada mais sai: campanha agendada não anda e
// nenhuma tela dizia por quê. A RPC `talkx_engine_cron_runs` era a única leitura desse
// histórico e não tinha chamador.
//
// A regra vive fora do .tsx porque o lint (react-refresh/only-export-components) só
// admite componente exportado em arquivo de componente.

import type { PillTone } from '../talkxShared';
import type { TalkXCronRun } from '@/hooks/integrations/useTalkXEngineCronRuns';

/** Estados do agendador do ponto de vista de quem opera. */
export type TalkXCronState = 'sem_agendamento' | 'parado' | 'falhando' | 'em_dia';

/** O job roda de minuto em minuto. */
export const TALKX_CRON_INTERVALO_SEGUNDOS = 60;

/**
 * Folga antes de chamar o motor de parado: 5 ciclos. Um único ciclo perdido seria alarme
 * falso — o pg_cron não dispara no segundo exato e a leitura da tela tem cache.
 */
export const TALKX_CRON_TOLERANCIA_SEGUNDOS = TALKX_CRON_INTERVALO_SEGUNDOS * 5;

/** `succeeded` é o único status de sucesso do pg_cron; o resto é falha. */
export function cronRunFalhou(run: TalkXCronRun): boolean {
  return run.status !== 'succeeded';
}

export interface TalkXCronSummary {
  state: TalkXCronState;
  /** Frase do estado, para quem opera. */
  label: string;
  pillLabel: string;
  tone: PillTone;
  /** Execuções lidas na janela. */
  total: number;
  /** Quantas delas não terminaram em `succeeded`. */
  falhas: number;
  /** Início da execução mais recente (ISO) ou `null` quando não há histórico. */
  ultimaExecucao: string | null;
  /** Idade da execução mais recente em segundos, ou `null` sem histórico. */
  idadeSegundos: number | null;
  /** Duração da execução mais recente que terminou, em segundos, ou `null`. */
  duracaoUltimaSegundos: number | null;
  /** Mensagem de retorno da falha mais recente, ou `null` quando não houve falha. */
  ultimaFalhaMensagem: string | null;
}

function ms(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Resume o histórico do agendador. `nowMs` entra como parâmetro para o teste fixar o
 * relógio sem mexer em timers.
 *
 * Precedência: sem histórico → parado → falhando → em dia. "Parado" vem antes de
 * "falhando" porque um motor que não roda mais é pior do que um que roda e erra: a lista
 * de falhas pode ser antiga e dar a impressão de que ainda há atividade.
 */
export function resumirCronRuns(
  runs: TalkXCronRun[],
  nowMs: number = Date.now(),
): TalkXCronSummary {
  const total = runs.length;
  const falhas = runs.filter(cronRunFalhou).length;
  const maisRecente = runs.reduce<TalkXCronRun | null>(
    (atual, run) => (atual === null || run.runid > atual.runid ? run : atual),
    null,
  );
  const inicio = ms(maisRecente?.startTime ?? null);
  const fim = ms(maisRecente?.endTime ?? null);
  const idadeSegundos = inicio === null ? null : Math.max(0, Math.round((nowMs - inicio) / 1000));
  const duracaoUltimaSegundos =
    inicio === null || fim === null || fim < inicio ? null : Math.round((fim - inicio) / 1000);
  const ultimaFalhaMensagem =
    runs.filter(cronRunFalhou).sort((a, b) => b.runid - a.runid)[0]?.returnMessage ?? null;

  const base = {
    total,
    falhas,
    ultimaExecucao: maisRecente?.startTime ?? null,
    idadeSegundos,
    duracaoUltimaSegundos,
    ultimaFalhaMensagem,
  };

  if (total === 0 || inicio === null) {
    return {
      ...base,
      state: 'sem_agendamento',
      label:
        'Nenhuma execução registrada: o agendador do motor não está agendado ou foi removido. Campanha agendada não dispara neste estado.',
      pillLabel: 'Sem agendamento',
      tone: 'danger',
    };
  }

  if ((idadeSegundos ?? 0) > TALKX_CRON_TOLERANCIA_SEGUNDOS) {
    return {
      ...base,
      state: 'parado',
      label: 'O motor parou de rodar: a última execução é antiga demais para o ciclo de 1 minuto.',
      pillLabel: 'Parado',
      tone: 'danger',
    };
  }

  if (falhas > 0) {
    return {
      ...base,
      state: 'falhando',
      label: `O motor está rodando, mas ${falhas} de ${total} execuções terminaram com erro.`,
      pillLabel: 'Com falhas',
      tone: 'warning',
    };
  }

  return {
    ...base,
    state: 'em_dia',
    label: 'O motor está rodando de minuto em minuto, sem falha na janela lida.',
    pillLabel: 'Em dia',
    tone: 'success',
  };
}
