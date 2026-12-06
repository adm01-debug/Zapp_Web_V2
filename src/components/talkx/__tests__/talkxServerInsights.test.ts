import { describe, it, expect } from 'vitest';
import {
  faixaDeHorario,
  mapServerInsights,
  resumoDoServidor,
  textoDoInsight,
  TOM_POR_PRIORIDADE,
} from '../tracking/talkxServerInsights';

/**
 * Leitura da RPC `talkx_insights`.
 *
 * O que este arquivo prova: resposta sem regra é "nenhuma regra com amostra", não erro
 * nem "0% de ganho"; cada regra vira texto com os números que o banco mandou; e a
 * faixa de 2h fecha a volta da meia-noite.
 */

/** Resposta real de produção em 06/12/2026 (90 dias, nenhuma campanha concluída). */
const PRODUCAO_VAZIO = {
  period: { from: '2026-09-07T08:44:42.949108+00:00', to: '2026-12-06T08:44:42.949108+00:00' },
  summary: { rule_count: 0, estimated_lift_pct: null },
  insights: [],
};

/** Formato que a RPC devolve quando as regras batem (jsonb_build_object do banco). */
const COM_REGRAS = {
  period: { from: '2026-09-07T00:00:00+00:00', to: '2026-12-06T00:00:00+00:00' },
  summary: { rule_count: 2, estimated_lift_pct: 32.4 },
  insights: [
    {
      id: 'best-window',
      type: 'timing',
      priority: 'high',
      action: 'prefill_send_window',
      sample: 1234,
      params: { hour: 14, window_hours: 2, reply_rate_pct: 12.5, avg_reply_rate_pct: 8.3, lift_pct: 50.6 },
    },
    {
      id: 'low-clicks',
      type: 'links',
      priority: 'low',
      action: 'review_clicks',
      sample: 9,
      params: { low_click_campaigns: 4, completed_campaigns: 9, avg_click_rate_pct: 1.2, max_rate_pct: 5 },
    },
  ],
};

describe('mapServerInsights', () => {
  it('período sem regra nenhuma vira lista vazia, sem inventar ganho', () => {
    const payload = mapServerInsights(PRODUCAO_VAZIO);
    expect(payload.insights).toEqual([]);
    expect(payload.estimatedLiftPct).toBeNull();
    expect(payload.ruleCount).toBe(0);
  });

  it('lê as regras com prioridade, amostra e parâmetros', () => {
    const payload = mapServerInsights(COM_REGRAS);
    expect(payload.insights).toHaveLength(2);
    expect(payload.estimatedLiftPct).toBe(32.4);
    expect(payload.insights[0]).toMatchObject({ id: 'best-window', priority: 'high', sample: 1234 });
    expect(payload.insights[1]).toMatchObject({ id: 'low-clicks', priority: 'low', sample: 9 });
  });

  it('resposta estranha não derruba a tela: prioridade desconhecida cai em baixa e item sem id sai', () => {
    const payload = mapServerInsights({
      insights: [
        { id: 'best-template', priority: 'urgentissima', sample: '320' },
        { priority: 'high' },
        null,
      ],
    });
    expect(payload.insights).toHaveLength(1);
    expect(payload.insights[0]).toMatchObject({ id: 'best-template', priority: 'low', sample: 320 });
  });

  it('resposta nula não vira erro', () => {
    expect(mapServerInsights(null)).toEqual({ insights: [], estimatedLiftPct: null, ruleCount: 0 });
  });
});

describe('faixaDeHorario', () => {
  it('monta a faixa de 2h e fecha a volta da meia-noite', () => {
    expect(faixaDeHorario(14, 2)).toBe('14h–16h');
    expect(faixaDeHorario(22, 2)).toBe('22h–00h');
    expect(faixaDeHorario(null, 2)).toBe('—');
  });
});

describe('textoDoInsight', () => {
  it('melhor horário diz a faixa, as duas taxas e a amostra', () => {
    const texto = textoDoInsight(mapServerInsights(COM_REGRAS).insights[0]);
    expect(texto.titulo).toBe('Melhor horário de envio: 14h–16h');
    expect(texto.descricao).toContain('12,5%');
    expect(texto.descricao).toContain('8,3%');
    expect(texto.descricao).toContain('50,6%');
    expect(texto.amostra).toBe('1.234 envios nessa faixa');
  });

  it('cliques baixos dizem quantas campanhas ficaram abaixo do mínimo', () => {
    const texto = textoDoInsight(mapServerInsights(COM_REGRAS).insights[1]);
    expect(texto.titulo).toBe('Cliques nos links abaixo do mínimo');
    expect(texto.descricao).toContain('1,2%');
    expect(texto.descricao).toContain('4 de 9 campanhas');
  });

  it('regra nova no banco aparece com o id, em vez de desaparecer da tela', () => {
    const texto = textoDoInsight({ id: 'regra-futura', type: 'x', priority: 'medium', sample: 7, params: {} });
    expect(texto.titulo).toContain('regra-futura');
  });
});

describe('resumoDoServidor', () => {
  it('sem regra, diz que faltou amostra — não diz que o ganho é zero', () => {
    const frase = resumoDoServidor(mapServerInsights(PRODUCAO_VAZIO));
    expect(frase).toBe('Nenhuma regra alcançou amostra suficiente neste período.');
    expect(frase).not.toContain('0%');
  });

  it('com ganho medido, mostra o número e avisa que é estimativa', () => {
    const frase = resumoDoServidor(mapServerInsights(COM_REGRAS));
    expect(frase).toContain('2 recomendações medidas');
    expect(frase).toContain('32,4%');
    expect(frase).toContain('não garantia');
  });

  it('com regras mas sem ganho medido, não cita porcentagem', () => {
    const payload = mapServerInsights({ ...COM_REGRAS, summary: { rule_count: 2, estimated_lift_pct: null } });
    expect(resumoDoServidor(payload)).toBe('2 recomendações medidas no servidor, sobre o período inteiro.');
  });
});

describe('TOM_POR_PRIORIDADE', () => {
  it('prioridade alta é a mais forte na pílula', () => {
    expect(TOM_POR_PRIORIDADE.high).toBe('danger');
    expect(TOM_POR_PRIORIDADE.medium).toBe('warning');
    expect(TOM_POR_PRIORIDADE.low).toBe('info');
  });
});
