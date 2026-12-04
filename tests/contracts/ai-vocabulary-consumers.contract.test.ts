import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  normalizeOperationalPriority,
  normalizeSentiment,
} from '../../src/lib/ai-vocabulary';

/**
 * Contrato dos consumidores de front do vocabulário canônico de IA
 * (etapas IA-021/IA-022).
 *
 * Antes deste contrato os consumidores comparavam o dado cru com literais em
 * inglês (`ai_sentiment === 'positive'`, `ai_priority === 'high'`). Como as
 * funções de análise passaram a gravar sentimento em pt-BR
 * ('positivo'/'negativo'/…) e prioridade em EN (low/medium/high/urgent), toda
 * comparação com o literal em inglês do sentimento virou código MORTO: o selo de
 * sentimento, o engajamento, o bônus de churn e o selo de prioridade nunca
 * disparavam. Este teste lê o FONTE dos consumidores e falha se a comparação
 * crua voltar — é o teste que "segura" o conserto no lugar.
 *
 * Além da varredura por regex, há um auto-teste dos detectores: sem ele, um
 * regex quebrado passaria a suíte inteira em silêncio.
 */

interface Consumer {
  path: string;
  /** Símbolos e módulo canônico (direto ou adaptador de nível de UI). */
  imports: readonly { module: string; symbols: readonly string[] }[];
}

const CONSUMERS: readonly Consumer[] = [
  {
    path: 'src/components/inbox/VirtualizedRealtimeList.tsx',
    imports: [
      { module: '@/lib/ai-vocabulary', symbols: ['normalizeOperationalPriority'] },
      { module: '@/lib/sentiment-level', symbols: ['sentimentLevel'] },
    ],
  },
  {
    path: 'src/components/inbox/contact-details/ContactHeaderSection.tsx',
    imports: [{
      module: '@/lib/ai-vocabulary',
      symbols: ['normalizeSentiment', 'normalizeOperationalPriority'],
    }],
  },
  {
    path: 'src/components/ai/churnRisk.ts',
    imports: [{ module: '@/lib/ai-vocabulary', symbols: ['normalizeSentiment'] }],
  },
  {
    path: 'src/hooks/integrations/useTalkXSegments.ts',
    imports: [{
      module: '@/lib/ai-vocabulary',
      symbols: ['SENTIMENT_VALUES', 'OPERATIONAL_PRIORITY_VALUES'],
    }],
  },
];

const read = (path: string) => readFileSync(path, 'utf8');

/** Comentários fora antes de varrer: o texto que documenta o defeito cita os literais. */
const stripComments = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

const SENTIMENT_LITERALS = ['positive', 'negative', 'neutral', 'critical'];

/**
 * Usos crus do sentimento em inglês em comparações
 * (`ai_sentiment === 'critical'`). Chaves de mapa como `negative:` são válidas
 * quando indexadas pelo nível já normalizado de `sentiment-level`.
 *
 * `'critical'` só entra na forma COMPARADA: nos arquivos de churn ele também é
 * nível de risco (`riskLevel === 'critical'`), que não é sentimento.
 */
function rawSentimentUses(source: string): string[] {
  const clean = stripComments(source);
  const hits: string[] = [];
  const push = (hit: string) => {
    if (!hits.includes(hit)) hits.push(hit);
  };
  for (const match of Array.from(
    clean.matchAll(/\w*sentiment\w*\s*(?:===|!==|==|!=)\s*['"]([a-z_]+)['"]/gi),
  )) {
    if (SENTIMENT_LITERALS.includes(match[1].toLowerCase())) push(match[0]);
  }

  // Mapas de nível em inglês são seguros somente quando a chave vem do
  // adaptador `sentimentLevel`. Indexar pelo campo cru ou pelo valor canônico
  // pt-BR de `normalizeSentiment` nunca casa com `negative`/`positive`.
  const normalizedLevelVariables = new Set(
    Array.from(clean.matchAll(/\b(?:const|let)\s+(\w+)\s*=\s*sentimentLevel\s*\(/g), (match) => match[1]),
  );
  const safeLevelIndex = (expression: string) => {
    const index = expression.trim();
    return normalizedLevelVariables.has(index) || /^sentimentLevel\s*\(/.test(index);
  };
  const hasEnglishLevelKey = (body: string) =>
    /\b(?:positive|negative|neutral|critical)\s*:/.test(body);

  const englishLevelMaps = new Set<string>();
  for (const declaration of clean.matchAll(
    /\bconst\s+(\w+)[^=]*=\s*\{([\s\S]*?)\}\s*;/g,
  )) {
    if (hasEnglishLevelKey(declaration[2])) englishLevelMaps.add(declaration[1]);
  }
  for (const access of clean.matchAll(/\b(\w+)\s*\[([^\]]+)\]/g)) {
    if (englishLevelMaps.has(access[1]) && !safeLevelIndex(access[2])) push(access[0]);
  }
  for (const inline of clean.matchAll(
    /\{([^{}]*\b(?:positive|negative|neutral|critical)\s*:[^{}]*)\}\s*\[([^\]]+)\]/g,
  )) {
    if (!safeLevelIndex(inline[2])) push(inline[0]);
  }
  return hits;
}

/**
 * Comparação crua com a prioridade operacional: só o campo lido direto
 * (`ai_priority === 'high'`) ou a variável crua (`priority === 'high'`).
 * `priority.value === 'high'` e `priorityLevel === 'high'` são o valor JÁ
 * normalizado — a escala do front é em inglês, então comparar com ela é o
 * código correto.
 */
function rawPriorityUses(source: string): string[] {
  return Array.from(
    stripComments(source).matchAll(/\b(?:ai_priority|priority)\s*(?:===|!==|==|!=)\s*['"]([^'"]*)['"]/gi),
  ).map((match) => match[0]);
}

/** Confirma que o símbolo é importado direto do vocabulário canônico. */
function importsSymbol(source: string, module: string, symbol: string): boolean {
  const pattern = new RegExp(
    `import\\s*\\{[^}]*\\b${symbol}\\b[^}]*\\}\\s*from\\s*'${module}'`,
  );
  return pattern.test(source);
}

describe('consumidores de front do vocabulário canônico (IA-021/IA-022)', () => {
  it.each(CONSUMERS)('$path lê o vocabulário canônico em vez de literal cru', ({ path, imports }) => {
    const source = read(path);

    for (const requirement of imports) {
      expect(source, `${path} não importa de ${requirement.module}`).toContain(`'${requirement.module}'`);
      for (const symbol of requirement.symbols) {
        expect(
          importsSymbol(source, requirement.module, symbol),
          `${path} não importa ${symbol} de ${requirement.module}`,
        ).toBe(true);
      }
    }
  });

  it.each(CONSUMERS)('$path não compara sentimento com literal em inglês', ({ path }) => {
    expect(rawSentimentUses(read(path))).toEqual([]);
  });

  it.each(CONSUMERS)('$path não compara prioridade com literal cru', ({ path }) => {
    expect(rawPriorityUses(read(path))).toEqual([]);
  });

  it('useTalkXSegments oferece exatamente as opções canônicas de filtro', () => {
    const source = read('src/hooks/integrations/useTalkXSegments.ts');

    // Sentimento em pt-BR e prioridade na escala EN, vindos das constantes
    // canônicas — nunca uma lista local que o banco não aceita.
    expect(source).toMatch(/value: 'ai_sentiment'[^}]*options: \[\.\.\.SENTIMENT_VALUES\]/);
    expect(source).toMatch(
      /value: 'ai_priority'[^}]*options: \[\.\.\.OPERATIONAL_PRIORITY_VALUES\]/,
    );
  });

  it('ChurnPredictionDashboard delega o cálculo ao consumidor canônico churnRisk', () => {
    const source = read('src/components/ai/ChurnPredictionDashboard.tsx');
    // O que importa é a DELEGAÇÃO: `computeChurnRisk` vem de `./churnRisk`. Não
    // importa se divide o `import` com outro nome do mesmo módulo (hoje
    // `CHURN_INDEX_METHOD`, do rótulo de origem do índice).
    expect(source).toMatch(/import\s*\{[^}]*\bcomputeChurnRisk\b[^}]*\}\s*from\s*'\.\/churnRisk'/);
    expect(source).toMatch(/\.map\(\(contact\)\s*=>\s*computeChurnRisk\(contact, now\)\)/);
  });
});

describe('os detectores pegam a reintrodução da comparação crua', () => {
  // Se um destes voltar a qualquer consumidor, o teste acima falha.
  const REGRESSIONS = [
    "if (contact.ai_sentiment === 'negative') score += 30;",
    "if (sentiment === 'positive') s += 25;",
    "} else if (contact.ai_sentiment === 'neutral') {",
    "if (contact.ai_sentiment === 'critical') {",
    "const SCORE = { negative: 30 }; SCORE[contact.ai_sentiment];",
    "const value = normalizeSentiment(contact.ai_sentiment).value; const SCORE = { negative: 30 }; SCORE[value];",
    "const score = { negative: 30 }[contact.ai_sentiment];",
    "const isHighPriority = conversation.contact.ai_priority === 'urgent';",
    "if (priority === 'high') {",
  ];

  it.each(REGRESSIONS)('detecta: %s', (source) => {
    expect(rawSentimentUses(source).length + rawPriorityUses(source).length).toBeGreaterThan(0);
  });

  it('não marca o código correto (comparação com o valor já normalizado)', () => {
    const CLEAN = [
      "if (sentiment.value === 'negativo') score += 30;",
      "} else if (sentimentValue === 'neutro') {",
      "if (priority.value === 'high' || priority.value === 'urgent') {",
      "const isHighPriority = priority.value === 'high';",
      "const level = score >= 80 ? 'critical' : 'low';",
      "if (risk.riskLevel === 'critical') total += 1;",
      "const level = sentimentLevel(contact.ai_sentiment); const SCORE = { negative: 30 }; SCORE[level];",
      "const score = { negative: 30 }[sentimentLevel(contact.ai_sentiment)];",
    ];
    for (const source of CLEAN) {
      expect(rawSentimentUses(source), source).toEqual([]);
      expect(rawPriorityUses(source), source).toEqual([]);
    }
  });
});

describe('as duas direções do vocabulário que os consumidores dependem', () => {
  it('dado legado em inglês continua sendo reconhecido (o que já está gravado)', () => {
    expect(normalizeSentiment('negative')).toEqual({ value: 'negativo', known: true });
    expect(normalizeSentiment('positive')).toEqual({ value: 'positivo', known: true });
    expect(normalizeSentiment('neutral')).toEqual({ value: 'neutro', known: true });
    expect(normalizeSentiment('critical')).toEqual({ value: 'critico', known: true });
    // Urgência pt-BR gravada na coluna do front → escala operacional EN.
    expect(normalizeOperationalPriority('alta')).toEqual({ value: 'high', known: true });
    expect(normalizeOperationalPriority('normal')).toEqual({ value: 'medium', known: true });
  });

  it('dado canônico é lido sem alteração', () => {
    expect(normalizeSentiment('negativo')).toEqual({ value: 'negativo', known: true });
    expect(normalizeOperationalPriority('urgent')).toEqual({ value: 'urgent', known: true });
  });

  it('desconhecido/ausente não vira rótulo nem prioridade alta', () => {
    for (const raw of [null, undefined, '', '   ', 'very_negative', 'urgente', 'none', 42, {}]) {
      expect(normalizeSentiment(raw), String(raw)).toEqual({ value: null, known: false });
    }
    for (const raw of [null, undefined, '', 'urgente', 'normal_', 7, []]) {
      expect(normalizeOperationalPriority(raw), String(raw)).toEqual({ value: null, known: false });
    }
    // `very_negative` NÃO pode ser adivinhado como 'negativo' (não há intensidade
    // na escala canônica) e `urgente` não é prioridade operacional.
    expect(normalizeSentiment('very_negative').value).not.toBe('negativo');
    expect(normalizeOperationalPriority('urgente').value).not.toBe('urgent');
  });
});
