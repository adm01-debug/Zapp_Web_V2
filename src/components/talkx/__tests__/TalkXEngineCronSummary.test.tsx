import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TalkXEngineCronSummary } from '../tracking/TalkXEngineCronCard';
import type { TalkXCronRun } from '@/hooks/integrations/useTalkXEngineCronRuns';

/**
 * Painel "Motor do Talk X" (aba Configurações do Talk X).
 *
 * O que este arquivo prova: a tela mostra o estado do agendador em texto, o selo e os
 * números da janela — e que o pior caso (job não agendado) é visível como tal, em vez de
 * aparecer como um painel vazio.
 */

const NOW = Date.parse('2026-12-06T12:00:00.000Z');

function run(over: Partial<TalkXCronRun> & { runid: number }): TalkXCronRun {
  return {
    status: 'succeeded',
    returnMessage: '1 row',
    startTime: '2026-12-06T11:59:30.000Z',
    endTime: '2026-12-06T11:59:30.100Z',
    ...over,
  };
}

describe('TalkXEngineCronSummary', () => {
  it('lista vazia aparece como "Sem agendamento", não como painel vazio', () => {
    const { container } = render(<TalkXEngineCronSummary runs={[]} nowMs={NOW} />);
    expect(container.querySelector('[data-talkx-cron="sem_agendamento"]')).not.toBeNull();
    expect(screen.getByText('Sem agendamento')).toBeInTheDocument();
    expect(screen.getByText(/não está agendado/)).toBeInTheDocument();
    expect(screen.getByText('nunca executou')).toBeInTheDocument();
  });

  it('motor rodando mostra idade, duração e contagem da janela', () => {
    const { container } = render(<TalkXEngineCronSummary runs={[run({ runid: 681464 })]} nowMs={NOW} />);
    expect(container.querySelector('[data-talkx-cron="em_dia"]')).not.toBeNull();
    expect(screen.getByText('Em dia')).toBeInTheDocument();
    // 30s desde o início da última execução.
    expect(screen.getByText(/30s/)).toBeInTheDocument();
    expect(screen.getByText('1 de 60')).toBeInTheDocument();
    expect(screen.getByText('Com erro')).toBeInTheDocument();
  });

  it('motor parado é danger e não diz que está em dia', () => {
    const antigo = new Date(NOW - 3600 * 1000).toISOString();
    const { container } = render(
      <TalkXEngineCronSummary runs={[run({ runid: 1, startTime: antigo, endTime: antigo })]} nowMs={NOW} />,
    );
    expect(container.querySelector('[data-talkx-cron="parado"]')).not.toBeNull();
    expect(screen.getByText('Parado')).toBeInTheDocument();
    expect(screen.queryByText('Em dia')).not.toBeInTheDocument();
  });

  it('falha recente aparece com a mensagem do banco', () => {
    const agora = new Date(NOW - 20 * 1000).toISOString();
    render(
      <TalkXEngineCronSummary
        runs={[
          run({ runid: 20, startTime: agora, endTime: agora }),
          run({ runid: 19, status: 'failed', returnMessage: 'statement timeout' }),
        ]}
        nowMs={NOW}
      />,
    );
    expect(screen.getByText('Com falhas')).toBeInTheDocument();
    expect(screen.getByText(/Erro mais recente/)).toHaveTextContent('statement timeout');
  });
});
