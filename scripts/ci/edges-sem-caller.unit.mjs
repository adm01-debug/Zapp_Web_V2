#!/usr/bin/env node
/**
 * Contrato: toda edge function de `supabase/functions/` ou tem chamador, ou está
 * registrada em `docs/agentes/funcoes-orfas-superadas.md`.
 *
 * Por que existe: a varredura de 17/12/2026 achou 14 edges sem nenhuma citação em
 * `src/`. Dez delas rodam por cron/webhook/porta pública — não são órfãs, só não
 * são chamadas pelo front. As outras quatro são órfãs de verdade, e descobrir isso
 * exigiu uma varredura manual que ninguém repete a cada PR. Daqui em diante, edge
 * nova sem chamador quebra o CI até alguém dizer, por escrito, como ela roda.
 *
 * "Chamador" aqui é qualquer citação do nome da edge FORA da própria pasta:
 *   - `supabase.functions.invoke('<nome>')` ou `fetch(.../functions/v1/<nome>)`
 *     em `src/` ou noutra edge;
 *   - `net.http_post(... /functions/v1/<nome> ...)` numa migration (é assim que o
 *     pg_cron chama, direto ou por função embrulho);
 *   - o nome citado no documento das órfãs mantidas de propósito.
 *
 * Limite conhecido: nome montado em runtime (variável, template) não é visto por
 * citação literal — como já acontece no guard do inventário do banco. Um falso
 * "órfã" desses se resolve registrando a edge no documento com a linha que a chama.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const DOC = 'docs/agentes/funcoes-orfas-superadas.md';
/** Onde um chamador pode estar. */
const DIRS_CHAMADORES = ['src', 'supabase/functions', 'supabase/migrations'];
/** Extensões que podem citar o nome de uma edge. */
const EXTENSOES = new Set(['.ts', '.tsx', '.js', '.mjs', '.sql']);
/** Gerado/espelho: citar aqui não é chamar. */
const IGNORAR = new Set(['src/integrations/supabase/types.ts']);

/** Arquivo cuja citação não prova chamada: teste e tela de documentação. */
export const ARQUIVO_NAO_CHAMADOR = (rel) =>
  rel.includes('/__tests__/') ||
  /\.test\.[a-z]+$/u.test(rel) ||
  rel.startsWith('src/components/docs/');

/** Nomes das edges: cada pasta de `supabase/functions/`, menos `_shared`. */
export function edgesDoRepositorio(raiz = RAIZ) {
  const dir = path.join(raiz, 'supabase', 'functions');
  let itens;
  try {
    itens = readdirSync(dir);
  } catch {
    return [];
  }
  return itens
    .filter((nome) => !nome.startsWith('_') && !nome.startsWith('.'))
    // `node_modules` é dependência instalada (`functions/node_modules`), não edge.
    .filter((nome) => nome !== 'node_modules')

    .filter((nome) => {
      try {
        return statSync(path.join(dir, nome)).isDirectory();
      } catch {
        return false;
      }
    })
    .sort();
}

/**
 * Corpus de chamadores: caminho relativo → conteúdo. A pasta da própria edge é
 * mantida (quem filtra é `citacoesDeEdge`), porque o mesmo arquivo pode citar
 * outra edge.
 */
export function corpusDeChamadores(raiz = RAIZ) {
  const arquivos = new Map();
  const anda = (dir) => {
    let itens;
    try {
      itens = readdirSync(dir);
    } catch {
      return;
    }
    for (const item of itens) {
      const abs = path.join(dir, item);
      const rel = path.relative(raiz, abs).split(path.sep).join('/');
      let st;
      try {
        st = statSync(abs);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        anda(abs);
        continue;
      }
      if (!EXTENSOES.has(path.extname(item))) continue;
      if (IGNORAR.has(rel)) continue;
      try {
        arquivos.set(rel, readFileSync(abs, 'utf8'));
      } catch { /* ilegível: não conta como chamador */ }
    }
  };
  for (const base of DIRS_CHAMADORES) anda(path.join(raiz, base));
  return arquivos;
}

/**
 * Arquivos que CHAMAM a edge, fora da pasta dela.
 *
 * "Chamar" é citar o nome como LITERAL entre aspas (`'nome'`, `"nome"` ou crase).
 * É a única forma que pega os três jeitos reais do repositório sem precisar
 * interpretar código: `supabase.functions.invoke('<nome>')`, o embrulho do
 * projeto (`callGmailFunction('gmail-send', …)`, `src/hooks/integrations/useGmail.ts:495`)
 * e a URL montada no SQL do pg_cron. Nome em comentário ou em prosa fica de fora
 * porque não leva aspas.
 *
 * Não contam como chamador, e por isso saem do corpus (`ARQUIVO_NAO_CHAMADOR`):
 *   - teste (`*.test.*`, `__tests__/`): exercita, não liga a edge ao produto, e o
 *     teste de uma edge costuma citar o nome de outra;
 *   - `src/components/docs/`: é a tela de documentação do produto, onde o nome da
 *     edge aparece entre aspas como texto de lista.
 */
/**
 * Configuração do deploy (`supabase/config.toml`): `[functions.<nome>]`.
 *
 * Edge exposta sem JWT (`verify_jwt = false`) é porta pública — webhook da Meta,
 * receptor de CSP, destino do pg_cron. Quem chama é o mundo, não o repositório:
 * a URL é cadastrada no painel de cada emissor, então citação literal em `src/`
 * nunca vai existir. O contrato aceita a configuração como prova de chamador.
 */
export function edgesPublicasNoConfig(texto) {
  const nomes = new Set();
  let atual = null;
  let semJwt = false;
  const fechar = () => { if (atual && semJwt) nomes.add(atual); };
  for (const linha of texto.split(/\r?\n/u)) {
    const cabecalho = /^\[functions\.([a-z0-9][a-z0-9-]*)\]\s*$/u.exec(linha);
    if (cabecalho) {
      fechar();
      atual = cabecalho[1];
      semJwt = false;
      continue;
    }
    if (/^\[/u.test(linha)) { fechar(); atual = null; semJwt = false; continue; }
    if (/^\s*verify_jwt\s*=\s*false\s*$/u.test(linha)) semJwt = true;
  }
  fechar();
  return nomes;
}

/**
 * Edge chamada por URL vinda do Vault: o `net.http_post` do pg_cron lê o endereço
 * de `vault.decrypted_secrets` (`promo_eventos_despachante_url`), então o nome da
 * edge não aparece literal na migration. O sufixo `_url` do segredo é a única
 * pista — o nome é comparado com os hífens convertidos em `_`.
 */
export function edgesPorSegredoVault(nome, corpus) {
  const segredo = `'${nome.replace(/-/gu, '_')}_url'`;
  for (const [rel, conteudo] of corpus) {
    if (rel.startsWith(`supabase/functions/${nome}/`)) continue;
    if (ARQUIVO_NAO_CHAMADOR(rel)) continue;
    if (conteudo.includes(segredo)) return true;
  }
  return false;
}


export function citacoesDeEdge(nome, corpus) {
  const propria = `supabase/functions/${nome}/`;
  const escapado = nome.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  // Duas formas: nome como literal entre aspas, ou a rota `/functions/v1/<nome>`
  // (é assim que o `fetch` entre edges e o `net.http_post` do pg_cron escrevem,
  // onde o nome vem colado na URL e não entre aspas).
  const literal = new RegExp(`['"\`]${escapado}['"\`]|/functions/v1/${escapado}(?![a-z0-9-])`, 'u');
  const achados = [];
  for (const [rel, conteudo] of corpus) {
    if (rel.startsWith(propria)) continue;
    if (ARQUIVO_NAO_CHAMADOR(rel)) continue;
    if (literal.test(conteudo)) achados.push(rel);
  }
  return achados.sort();
}

/** Nomes de edge citados em `code spans` do documento das órfãs. */
export function edgesCitadasNoDoc(texto) {
  const nomes = new Set();
  for (const m of texto.matchAll(/`([a-z0-9][a-z0-9-]{2,})`/giu)) nomes.add(m[1]);
  return nomes;
}

/**
 * Violações: edge sem chamador e sem registro no documento.
 *
 * Edge registrada que GANHA chamador depois não vira violação — o registro passa a
 * ser histórico, e tirar a linha é decisão de quem mexer no documento.
 */
export function violacoesDasEdges({ edges, corpus, documentadas, publicas = new Set() }) {
  const violacoes = [];
  for (const nome of edges) {
    if (citacoesDeEdge(nome, corpus).length > 0) continue;
    if (publicas.has(nome)) continue;
    if (edgesPorSegredoVault(nome, corpus)) continue;

    if (documentadas.has(nome)) continue;
    violacoes.push(`edge "${nome}" nao tem chamador em ${DIRS_CHAMADORES.join(', ')} nem linha em ${DOC}`);
  }
  return violacoes;
}

// ─────────────────────────── testes ───────────────────────────

const CORPUS_SINTETICO = new Map([
  ['src/hooks/useAlgo.ts', "supabase.functions.invoke('edge-com-caller')"],
  ['supabase/functions/edge-orfa/index.ts', 'edge-orfa faz tudo sozinha'],
  ['supabase/migrations/20260101000000_cron.sql', "net.http_post(url := '.../functions/v1/edge-por-cron')"],
  // Menção, não chamada: texto da tela de documentação e teste de outra edge —
  // os dois com o nome entre aspas, que é o engano que o filtro precisa cobrir.
  ['src/components/docs/featuresSectionsData.ts', '["edge-so-mencionada", "outra"]'],
  ['supabase/functions/outra/index.test.ts', "invoke('edge-so-mencionada')"],
]);

test('o repositório real não tem edge órfã sem registro', () => {
  const edges = edgesDoRepositorio();
  assert.ok(edges.length > 50, `esperava mais de 50 edges, veio ${edges.length}`);
  const corpus = corpusDeChamadores();
  const documentadas = edgesCitadasNoDoc(readFileSync(path.join(RAIZ, DOC), 'utf8'));
  const publicas = edgesPublicasNoConfig(readFileSync(path.join(RAIZ, 'supabase', 'config.toml'), 'utf8'));
  assert.deepEqual(violacoesDasEdges({ edges, corpus, documentadas, publicas }), []);

});

test('edge chamada pelo front passa', () => {
  assert.deepEqual(
    violacoesDasEdges({ edges: ['edge-com-caller'], corpus: CORPUS_SINTETICO, documentadas: new Set() }),
    [],
  );
});

test('edge chamada por migration (cron) passa', () => {
  assert.deepEqual(
    violacoesDasEdges({ edges: ['edge-por-cron'], corpus: CORPUS_SINTETICO, documentadas: new Set() }),
    [],
  );
});

test('citação dentro da própria pasta NÃO conta como chamador', () => {
  const violacoes = violacoesDasEdges({
    edges: ['edge-orfa'],
    corpus: CORPUS_SINTETICO,
    documentadas: new Set(),
  });
  assert.equal(violacoes.length, 1);
  assert.match(violacoes[0], /edge-orfa/);
});

test('edge órfã registrada no documento passa', () => {
  assert.deepEqual(
    violacoesDasEdges({ edges: ['edge-orfa'], corpus: CORPUS_SINTETICO, documentadas: new Set(['edge-orfa']) }),
    [],
  );
});

test('o documento é lido por code span, não por nome solto no texto', () => {
  const nomes = edgesCitadasNoDoc('texto com voice-copilot-action solto e `send-rate-limit-alert` em span');
  assert.ok(nomes.has('send-rate-limit-alert'));
  assert.ok(!nomes.has('voice-copilot-action'));
});

test('a lista de edges ignora `_shared` e arquivos soltos', () => {
  const edges = edgesDoRepositorio();
  assert.ok(!edges.includes('_shared'));
  assert.ok(edges.includes('voice-copilot-action'));
});

test('citação em teste ou na tela de documentação NÃO é chamador', () => {
  assert.deepEqual(citacoesDeEdge('edge-so-mencionada', CORPUS_SINTETICO), []);
  const violacoes = violacoesDasEdges({
    edges: ['edge-so-mencionada'],
    corpus: CORPUS_SINTETICO,
    documentadas: new Set(),
  });
  assert.equal(violacoes.length, 1);
});

test('nome dentro de outro nome não conta como chamada', () => {
  const corpus = new Map([['src/hooks/useX.ts', "invoke('edge-por-cron-2')"]]);
  assert.deepEqual(citacoesDeEdge('edge-por-cron', corpus), []);
  assert.deepEqual(citacoesDeEdge('edge-por-cron-2', corpus), ['src/hooks/useX.ts']);
});

test('embrulho do projeto conta como chamada (nome literal fora de invoke)', () => {
  const corpus = new Map([['src/hooks/integrations/useGmail.ts', "callGmailFunction('gmail-send', {})"]]);
  assert.deepEqual(citacoesDeEdge('gmail-send', corpus), ['src/hooks/integrations/useGmail.ts']);
});
