import { describe, expect, it } from 'vitest';

import {
  rankHelpTopicsByViews,
  TALKX_TOP_TOPICS_MIN_VIEWS,
  type TalkXHelpTopTopic,
} from '../talkxTopTopics';

const TEMAS = [
  { slug: 'primeira-campanha' },
  { slug: 'segmentacao-crm-360' },
  { slug: 'templates-com-variaveis' },
];

function hit(article_id: string, views: number): TalkXHelpTopTopic {
  return { article_id, views, unique_viewers: Math.max(1, Math.round(views / 3)) };
}

const IDS = new Set([
  'primeira-campanha/visao-geral',
  'segmentacao-crm-360/segmentos',
  'segmentacao-crm-360/badge-crm-360',
  'templates-com-variaveis/templates-de-mensagem',
]);

describe('ranking da grade de topicos da Ajuda (X191)', () => {
  it('abaixo do piso mantem a ordem do indice e o rotulo "Topicos"', () => {
    const result = rankHelpTopicsByViews(TEMAS, [hit('segmentacao-crm-360/segmentos', 29)], IDS);

    expect(result.ranked).toBe(false);
    expect(result.totalViews).toBe(29);
    expect(result.topics).toEqual(TEMAS);
  });

  it('no piso exato ja ordena pelos artigos mais lidos', () => {
    const result = rankHelpTopicsByViews(
      TEMAS,
      [hit('segmentacao-crm-360/segmentos', 20), hit('segmentacao-crm-360/badge-crm-360', 10)],
      IDS,
    );

    expect(TALKX_TOP_TOPICS_MIN_VIEWS).toBe(30);
    expect(result.ranked).toBe(true);
    expect(result.topics.map((t) => t.slug)).toEqual([
      'segmentacao-crm-360',
      'primeira-campanha',
      'templates-com-variaveis',
    ]);
  });

  it('artigo fora do indice nao conta para o piso nem para a ordem', () => {
    const result = rankHelpTopicsByViews(
      TEMAS,
      [hit('segmentacao-crm-360/segmentos', 29), hit('topico-antigo/artigo-removido', 500)],
      IDS,
    );

    expect(result.ranked).toBe(false);
    expect(result.totalViews).toBe(29);
  });

  it('sem leitura nenhuma a grade fica na ordem do indice', () => {
    const result = rankHelpTopicsByViews(TEMAS, [], IDS);

    expect(result).toEqual({ topics: TEMAS, ranked: false, totalViews: 0 });
  });
});
