import { describe, it, expect } from 'vitest';
import {
  resumirCronRuns,
  cronRunFalhou,
  TALKX_CRON_TOLERANCIA_SEGUNDOS,
} from '../tracking/talkxCronRuns';
import type { TalkXCronRun } from '@/hooks/integrations/useTalkXEngineCronRuns';

/**
 * Regra do painel "Motor do Talk X" (`talkx_engine_cron_runs`).
 *
 * O que este arquivo prova: cada situação do agendador vira UM estado com o texto certo —
 * inclusive as duas que motivaram o painel: job que não está agendado (campanha agendada
 * nunca dispara) e motor que parou de rodar.
 */

const NOW = Date.parse('2026-12-06T12:00:00.000Z');

function run(over: Partial<TalkXCronRun> & { runid: number }): TalkXCronRun {
  return {
    status: 'succeeded',
    returnMessage: '1 row',
    startTime: '2026-12-06T11:59:00.000Z',
    endTime: '2026-12-06T11:59:00.100Z',
    ...over,
  };
}

describe('resumirCronRuns', () => {
  it('sem nenhuma execução, acusa que o job não está agendado', () => {
    const resumo = resumirCronRuns([], NOW);
    expect(resumo.state).toBe('sem_agendamento');
    expect(resumo.pillLabel).toBe('Sem agendamento');
    expect(resumo.tone).toBe('danger');
    expect(resumo.label).toContain('não está agendado');
    expect(resumo.idadeSegundos).toBeNull();
    expect(resumo.total).toBe(0);
  });

  it('última execução antiga além da tolerância = motor parado', () => {
    const parado = new Date(NOW - (TALKX_CRON_TOLERANCIA_SEGUNDOS + 60) * 1000).toISOString();
    const resumo = resumirCronRuns([run({ runid: 1, startTime: parado, endTime: parado })], NOW);
    expect(resumo.state).toBe('parado');
    expect(resumo.tone).toBe('danger');
    expect(resumo.idadeSegundos).toBe(TALKX_CRON_TOLERANCIA_SEGUNDOS + 60);
  });

  it('parado tem precedência sobre falha antiga', () => {
    const antigo = new Date(NOW - 3600 * 1000).toISOString();
    const resumo = resumirCronRuns(
      [run({ runid: 2, status: 'failed', startTime: antigo, endTime: antigo })],
      NOW,
    );
    expect(resumo.state).toBe('parado');
    expect(resumo.falhas).toBe(1);
  });

  it('rodando no ciclo mas com erro recente = com falhas', () => {
    const agora = new Date(NOW - 30 * 1000).toISOString();
    const resumo = resumirCronRuns(
      [
        run({ runid: 10, startTime: agora, endTime: agora }),
        run({ runid: 9, status: 'failed', returnMessage: 'canceling statement due to statement timeout' }),
      ],
      NOW,
    );
    expect(resumo.state).toBe('falhando');
    expect(resumo.tone).toBe('warning');
    expect(resumo.falhas).toBe(1);
    expect(resumo.label).toContain('1 de 2');
    expect(resumo.ultimaFalhaMensagem).toContain('statement timeout');
  });

  it('medida real de produção: 200 execuções seguidas sem erro = em dia', () => {
    const runs = Array.from({ length: 200 }, (_, i) => {
      const inicio = new Date(NOW - (i + 1) * 60_000).toISOString();
      const fim = new Date(NOW - (i + 1) * 60_000 + 60).toISOString();
      return run({ runid: 681_464 - i, startTime: inicio, endTime: fim });
    });
    const resumo = resumirCronRuns(runs, NOW);
    expect(resumo.state).toBe('em_dia');
    expect(resumo.tone).toBe('success');
    expect(resumo.falhas).toBe(0);
    expect(resumo.total).toBe(200);
    expect(resumo.ultimaExecucao).toBe(new Date(NOW - 60_000).toISOString());
    expect(resumo.duracaoUltimaSegundos).toBe(0);
    expect(resumo.ultimaFalhaMensagem).toBeNull();
  });

  it('a execução mais recente é a de maior runid, não a primeira da lista', () => {
    const velho = new Date(NOW - 240 * 1000).toISOString();
    const novo = new Date(NOW - 20 * 1000).toISOString();
    const resumo = resumirCronRuns(
      [run({ runid: 5, startTime: velho, endTime: velho }), run({ runid: 7, startTime: novo, endTime: novo })],
      NOW,
    );
    expect(resumo.ultimaExecucao).toBe(novo);
    expect(resumo.state).toBe('em_dia');
  });

  it('execução em andamento (sem fim) não inventa duração', () => {
    const agora = new Date(NOW - 10 * 1000).toISOString();
    const resumo = resumirCronRuns([run({ runid: 3, startTime: agora, endTime: null })], NOW);
    expect(resumo.duracaoUltimaSegundos).toBeNull();
    expect(resumo.state).toBe('em_dia');
  });
});

describe('cronRunFalhou', () => {
  it('só "succeeded" conta como sucesso', () => {
    expect(cronRunFalhou(run({ runid: 1 }))).toBe(false);
    expect(cronRunFalhou(run({ runid: 1, status: 'failed' }))).toBe(true);
    expect(cronRunFalhou(run({ runid: 1, status: 'running' }))).toBe(true);
  });
});
