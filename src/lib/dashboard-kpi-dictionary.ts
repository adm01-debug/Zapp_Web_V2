/**
 * DASH-006 — dicionário de indicadores do dashboard.
 *
 * Fonte única de verdade para "o que este número significa": unidade, numerador
 * e denominador de cada KPI que aparece nas abas Visão Geral, SLA, Satisfação,
 * Atendentes, Metas, War Room e Sentimento.
 *
 * Regras:
 * - as definições descrevem o que o código realmente calcula (RPCs/math hooks),
 *   não uma definição genérica de manual;
 * - `denominator` só é "não se aplica" quando o número é contagem direta;
 * - toda definição precisa de unidade, numerador e denominador preenchidos —
 *   garantido por `dashboard-kpi-dictionary.test.ts`.
 */

/** Como ler o número na tela. */
export type KpiUnit = 'contagem' | 'percentual' | 'duracao' | 'pontuacao' | 'fracao';

export interface KpiDefinition {
  /** Identificador estável (usado no `labelAdornment`/tooltip). */
  key: string;
  /** Rótulo exibido ao usuário. Casa com o label do cartão. */
  label: string;
  /** Rótulos alternativos do mesmo indicador (variações por papel do usuário). */
  aliases?: readonly string[];
  unit: KpiUnit;
  /** Unidade escrita em PT-BR ("conversas", "%", "segundos", "pontos −100 a 100"). */
  unitLabel: string;
  /** O que entra no numerador. */
  numerator: string;
  /** O que entra no denominador ("não se aplica" para contagem direta). */
  denominator: string;
  /** Cuidado de leitura que evita interpretação errada. */
  note?: string;
}

export interface KpiGroup {
  id: string;
  title: string;
  items: readonly KpiDefinition[];
}

const NAO_SE_APLICA = 'Não se aplica — o indicador é uma contagem direta, sem divisão.';

export const KPI_DICTIONARY: readonly KpiGroup[] = [
  {
    id: 'visao-geral',
    title: 'Visão geral',
    items: [
      {
        key: 'conversas-abertas',
        label: 'Conversas Abertas',
        aliases: ['Fila: Conversas Abertas', 'Conversas abertas'],
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas com status aberto no momento da leitura.',
        denominator: NAO_SE_APLICA,
        note: 'Na faixa diária, o mesmo nome aparece como conversas abertas por dia civil de São Paulo.',
      },
      {
        key: 'nao-lidas',
        label: 'Não Lidas',
        aliases: ['Fila: Não Lidas'],
        unit: 'contagem',
        unitLabel: 'mensagens',
        numerator: 'Mensagens recebidas ainda sem leitura pelo atendente.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'tempo-mediano-resposta',
        label: 'Tempo Mediano de Resposta',
        aliases: ['Meu Tempo Mediano de Resposta', 'Tempo de resposta'],
        unit: 'duracao',
        unitLabel: 'segundos (exibidos em duração curta)',
        numerator: 'Mediana dos segundos entre a mensagem do cliente e a primeira resposta do atendente.',
        denominator: 'Conversas com primeira resposta registrada no período.',
        note: 'É mediana, não média: uma conversa esquecida não distorce o número. Dias sem amostra ficam fora da série.',
      },
      {
        key: 'atendentes-online',
        label: 'Atendentes Online',
        unit: 'fracao',
        unitLabel: 'fração (online/total) e %',
        numerator: 'Atendentes com presença online agora.',
        denominator: 'Atendentes cadastrados e ativos na fila.',
      },
      {
        key: 'minhas-conversas-ativas',
        label: 'Minhas Conversas Ativas',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas abertas atribuídas ao atendente logado.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'recebidas',
        label: 'Recebidas',
        unit: 'contagem',
        unitLabel: 'mensagens',
        numerator: 'Mensagens recebidas do cliente nos dias do período.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'enviadas',
        label: 'Enviadas',
        unit: 'contagem',
        unitLabel: 'mensagens',
        numerator: 'Mensagens enviadas pelo atendimento nos dias do período.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'novos-contatos',
        label: 'Novos contatos',
        unit: 'contagem',
        unitLabel: 'contatos',
        numerator: 'Contatos criados no período.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'resolvidas',
        label: 'Resolvidas',
        aliases: ['Resolvidas Hoje', 'Minhas Resolvidas Hoje'],
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas marcadas como resolvidas no período (ou no dia, no cartão de hoje).',
        denominator: NAO_SE_APLICA,
        note: 'O cartão do topo conta o dia corrente; a faixa diária soma os dias do período.',
      },
    ],
  },
  {
    id: 'sla',
    title: 'SLA de primeira resposta',
    items: [
      {
        key: 'taxa-geral-sla',
        label: 'Taxa Geral SLA',
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Conversas cuja primeira resposta ficou dentro do prazo do SLA aplicável.',
        denominator: 'Conversas com SLA aplicável e primeira resposta já avaliada no período.',
        note: 'Conversa pendente não conta como sucesso. Sem nenhuma conversa avaliada a taxa não existe e a tela mostra ausência de amostra, nunca 100%.',
      },
      {
        key: 'no-prazo',
        label: 'No Prazo',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas cuja primeira resposta foi enviada dentro do prazo de SLA.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'violacoes',
        label: 'Violações',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas cuja primeira resposta ultrapassou o prazo de SLA.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'total-conversas-sla',
        label: 'Total Conversas',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas com SLA aplicável no período selecionado.',
        denominator: NAO_SE_APLICA,
        note: 'É o denominador da Taxa Geral SLA (avaliadas + pendentes).',
      },
    ],
  },
  {
    id: 'satisfacao',
    title: 'Satisfação (CSAT e NPS)',
    items: [
      {
        key: 'csat',
        label: 'CSAT',
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Respostas de satisfação com nota maior ou igual a 4.',
        denominator: 'Respostas de satisfação registradas no período.',
        note: 'Sem nenhuma resposta no período o cartão mostra "—", nunca 0%: ausência de avaliação não é insatisfação.',
      },
      {
        key: 'nps',
        label: 'NPS',
        unit: 'pontuacao',
        unitLabel: 'pontos (−100 a 100)',
        numerator: '% de promotores (nota 9 ou 10) menos % de detratores (nota 0 a 6).',
        denominator: 'Respostas de NPS no período (passivos de 7 a 8 entram no denominador, não no cálculo).',
        note: 'Sem respostas no período o cartão mostra "—".',
      },
      {
        key: 'respostas-csat',
        label: 'Respostas CSAT',
        unit: 'contagem',
        unitLabel: 'respostas',
        numerator: 'Avaliações de satisfação recebidas no período.',
        denominator: NAO_SE_APLICA,
        note: 'É o denominador do CSAT — use junto para saber se a nota tem amostra.',
      },
      {
        key: 'satisfacao-notas-4',
        label: 'Satisfação (notas ≥ 4)',
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Avaliações com nota maior ou igual a 4.',
        denominator: 'Avaliações recebidas pelos atendentes no período.',
      },
    ],
  },
  {
    id: 'atendentes',
    title: 'Atendentes',
    items: [
      {
        key: 'agentes-online',
        label: 'Agentes online',
        unit: 'fracao',
        unitLabel: 'fração (online/total)',
        numerator: 'Atendentes com presença online agora.',
        denominator: 'Atendentes listados no painel de desempenho.',
      },
      {
        key: 'conversas-resolvidas-atendente',
        label: 'Conversas resolvidas',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas resolvidas pelos atendentes no período do painel.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'tempo-medio-resposta',
        label: 'Tempo médio de resposta',
        unit: 'duracao',
        unitLabel: 'segundos (exibidos em duração curta)',
        numerator: 'Soma dos tempos de primeira resposta dividida pelo número de conversas respondidas.',
        denominator: 'Conversas respondidas no período (média, diferente da mediana do topo).',
        note: 'Média é sensível a casos extremos; a faixa do topo usa mediana por isso.',
      },
    ],
  },
  {
    id: 'fila',
    title: 'Fila e War Room',
    items: [
      {
        key: 'na-fila',
        label: 'Na Fila',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas aguardando atendimento em todas as filas.',
        denominator: NAO_SE_APLICA,
        note: 'Acima de 30 conversas o cartão entra em alerta.',
      },
      {
        key: 'sla-violados',
        label: 'SLA Violados',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas com prazo de primeira resposta já estourado.',
        denominator: NAO_SE_APLICA,
        note: 'Acima de 5 conversas o cartão entra em estado crítico.',
      },
      {
        key: 'em-risco',
        label: 'Em Risco',
        unit: 'contagem',
        unitLabel: 'conversas',
        numerator: 'Conversas ainda no prazo, mas próximas do limite do SLA.',
        denominator: NAO_SE_APLICA,
      },
    ],
  },
  {
    id: 'sentimento',
    title: 'Sentimento',
    items: [
      {
        key: 'positivo-pct',
        label: '% Positivo',
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Mensagens classificadas com sentimento positivo.',
        denominator: 'Mensagens classificadas no período.',
      },
      {
        key: 'negativo-pct',
        label: '% Negativo',
        aliases: ['Taxa de Negativos'],
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Mensagens classificadas com sentimento negativo.',
        denominator: 'Mensagens classificadas no período.',
      },
      {
        key: 'sentimento-medio',
        label: 'Sentimento Médio',
        unit: 'pontuacao',
        unitLabel: 'pontos (−1 a 1)',
        numerator: 'Média do escore de sentimento das mensagens classificadas.',
        denominator: 'Mensagens classificadas no período.',
      },
      {
        key: 'alertas-sentimento',
        label: 'Alertas de Sentimento',
        aliases: ['Total de Alertas'],
        unit: 'contagem',
        unitLabel: 'alertas',
        numerator: 'Alertas de sentimento negativo disparados no período.',
        denominator: NAO_SE_APLICA,
      },
    ],
  },
  {
    id: 'metas',
    title: 'Metas e desafios',
    items: [
      {
        key: 'progresso-geral',
        label: 'Progresso Geral',
        unit: 'percentual',
        unitLabel: '%',
        numerator: 'Soma do progresso das metas ativas do dia.',
        denominator: 'Soma das metas ativas do dia.',
        note: 'Progresso é limitado a 100% por meta: ultrapassar a meta não compensa outra meta atrasada.',
      },
      {
        key: 'metas-concluidas',
        label: 'Metas Concluídas',
        unit: 'contagem',
        unitLabel: 'metas',
        numerator: 'Metas com progresso igual ou acima de 100% hoje.',
        denominator: NAO_SE_APLICA,
      },
      {
        key: 'metas-em-andamento',
        label: 'Em Andamento',
        unit: 'contagem',
        unitLabel: 'metas',
        numerator: 'Metas ativas com progresso entre 1% e 99% hoje.',
        denominator: NAO_SE_APLICA,
      },
    ],
  },
];

/** Todas as definições, achatadas — útil para busca e validação. */
export const KPI_DEFINITIONS: readonly KpiDefinition[] = KPI_DICTIONARY.flatMap((group) => group.items);

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Grupo ao qual a definição pertence (para exibir contexto na busca). */
export function findKpiGroup(def: KpiDefinition): KpiGroup | undefined {
  return KPI_DICTIONARY.find((group) => group.items.includes(def));
}

/**
 * Definição de um indicador pelo rótulo exibido (ou alias).
 * `groupId` desempata rótulos repetidos em telas diferentes.
 */
export function findKpiDefinition(label: string, options?: { groupId?: string }): KpiDefinition | null {
  const target = normalize(label);
  const groups = options?.groupId
    ? KPI_DICTIONARY.filter((group) => group.id === options.groupId)
    : KPI_DICTIONARY;
  for (const group of groups) {
    for (const def of group.items) {
      const names = [def.label, ...(def.aliases ?? [])];
      if (names.some((name) => normalize(name) === target)) return def;
    }
  }
  return null;
}

/** Busca livre no dicionário: rótulo, unidade, numerador ou denominador. */
export function searchKpiDefinitions(term: string): readonly KpiDefinition[] {
  const query = normalize(term);
  if (!query) return KPI_DEFINITIONS;
  return KPI_DEFINITIONS.filter((def) =>
    [def.label, def.unitLabel, def.numerator, def.denominator, def.note ?? '']
      .some((field) => normalize(field).includes(query)),
  );
}