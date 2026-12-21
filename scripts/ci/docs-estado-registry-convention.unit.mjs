#!/usr/bin/env node
// Guarda dos três documentos de inventário do V2: ESTADO.md, FEATURE_REGISTRY.md e
// TESTING_CONVENTION.md (lacuna 009-010 do PLANO_100_ETAPAS_PARIDADE_V1_V3).
//
// O defeito que estes testes fecham é o de documentação que envelhece calada: nenhum dos
// três arquivos existia, e um inventário escrito à mão ("quem chama cada edge", "o que cada
// view entrega") vira mentira na primeira edge nova ou no primeiro componente trocado. Aqui
// a tabela é RECALCULADA a partir do código e comparada com o texto publicado:
//
//   * ESTADO.md      — conjunto de edges == conjunto de `supabase/functions/*/index.ts`;
//                      grupo == primeiro chamador real na ordem A→B→C→D;
//                      toda âncora `arquivo:linha` citada existe e cita a própria edge;
//                      edge marcada como órfã (grupo E) não tem chamador nenhum no repo.
//   * FEATURE_REGISTRY.md — conjunto de views == `VIEW_MAP` + `SPECIAL_VIEWS` do
//                      ViewRouter; componente, arquivo e classificação batem com o código.
//   * TESTING_CONVENTION.md — cada pasta/runner que o texto afirma existe de fato, e as
//                      linhas de comando citadas estão no `ci.yml`/`package.json` reais.
//
// Mudou o código? O vermelho obriga a atualizar o documento na mesma entrega.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const IGNORAR = new Set(['node_modules', '.git', 'dist', 'coverage', '.tmp']);
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const linhasDe = (p) => fs.readFileSync(p, 'utf8').split('\n');
const relativo = (p) => path.relative(raiz, p).split(path.sep).join('/');
const normalizaEspacos = (texto) => texto.replace(/\s+/g, ' ').trim();

function andar(dir, filtro) {
  const achados = [];
  const pilha = [dir];
  while (pilha.length > 0) {
    const atual = pilha.pop();
    for (const entrada of fs.readdirSync(atual, { withFileTypes: true })) {
      if (entrada.isDirectory()) {
        if (!IGNORAR.has(entrada.name)) pilha.push(path.join(atual, entrada.name));
      } else if (filtro(entrada.name)) {
        achados.push(path.join(atual, entrada.name));
      }
    }
  }
  return achados;
}

const ehTeste = (p) => /\.test\.[a-z]+$/.test(p) || /__tests__/.test(p);

// ---------------------------------------------------------------- edges (ESTADO.md)
const dirFuncoes = path.join(raiz, 'supabase/functions');
const edgesReais = fs.readdirSync(dirFuncoes, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name !== '_shared' && !e.name.startsWith('.'))
  .map((e) => e.name)
  .filter((n) => fs.existsSync(path.join(dirFuncoes, n, 'index.ts')))
  .sort();

// `invoke(` = chamada direta do supabase-js; `invokeEdge(` = wrapper central do front
// (src/lib/invokeEdge.ts) que injeta o id de correlacao — mesmo chamador de front, grupo A.
// A forma com generic (`invokeEdge<X>('edge')`, inclusive multi-linha) e coberta por
// `linhasDaInvocacao`, porque a busca por linha nao enxerga o nome depois do `>`.
const rota = (n) => new RegExp(`/functions/v1/${n}(?![\\w-])`);
const CRON = /cron\.schedule|net\.http_post|pg_cron|supabase_functions\.http_request|http_request_queue/i;

// Nem todo agendador escreve `/functions/v1/<edge>` numa linha só. Dois padrões
// reais deste repo montam o alvo sem nunca citar a rota inteira:
//   1. a URL vem do Vault e a edge irmã sai por substituição —
//      `regexp_replace(v_scheduler_url, '/talkx-scheduler$', '/talkx-storage-purge')`
//      (trigger_talkx_engine_tick, talkx_run_data_job_sync_contact_attributes);
//   2. o NOME da edge é gravado como dado da fila que o despachante consome —
//      `'copilot-live',` em `ai_jobs.function_name`.
// Sem reconhecer isso a guarda publicava como ÓRFÃO o motor que dispara o
// agendamento do Talk X a cada minuto — convite para alguém apagar código vivo.
// Só vale em arquivo que já passou no teste de agendador (`CRON`), o nome
// precisa estar entre aspas (como caminho `'/edge'` ou literal `'edge'`) e
// delimitado, e comentário de SQL não conta como chamador.
const nomeCitado = (n) => new RegExp(`['"\`]/?${n}(?![\\w-])`);
const ehComentarioSql = (linha) => linha.trim().startsWith('--');

// Bloco `/* ... */` tamb?m n?o ? chamador, e o cabe?alho de contrato das edges cita a
// rota da PR?PRIA edge como contrato (`POST /functions/v1/external-send-message` em
// `supabase/functions/integration-messages/`). Sem isto a guarda publicava grupo B para
// uma edge que s? tem entrada externa (`config.toml`, grupo D).
// A varredura do front (`src/`) continua linha a linha: nenhum arquivo de produto
// documenta rota de edge em coment?rio, e passar a ignorar o que o autor comentou l? seria
// dar ao c?digo uma sa?da para esconder chamador.
const linhasForaDeComentario = (caminho) => {
  let dentroDoBloco = false;
  return linhasDe(caminho).map((linha) => {
    if (dentroDoBloco) {
      if (linha.includes('*/')) dentroDoBloco = false;
      return '';
    }
    const abre = linha.indexOf('/*');
    if (abre < 0) return linha;
    const fecha = linha.indexOf('*/', abre + 2);
    if (fecha < 0) {
      dentroDoBloco = true;
      return linha.slice(0, abre);
    }
    return linha.slice(0, abre) + linha.slice(fecha + 2);
  });
};

const srcTs = andar(path.join(raiz, 'src'), (n) => /\.(ts|tsx)$/.test(n)).filter((p) => !ehTeste(p));
const funcoesTs = andar(dirFuncoes, (n) => /\.ts$/.test(n)).filter((p) => !ehTeste(p));
const migracoes = andar(path.join(raiz, 'supabase/migrations'), (n) => n.endsWith('.sql'));

// `invokeEdge<Resultado>(` e o generic quebrado em várias linhas são a forma
// normal do wrapper no front (src/lib/invokeEdge.ts). A busca por linha não
// enxerga o nome da edge quando ela está DEPOIS do `>` do generic, e publicar
// grupo B nesse caso esconde um chamador de front real (o grupo A vence B).
// `call<Algo>Function(` cobre o wrapper que recebe o NOME da edge como primeiro
// argumento em vez da URL (src/hooks/gmail/gmailApi.ts: `callGmailFunction('gmail-send')`,
// usado por src/hooks/integrations/useGmail.ts e useGmailLabels.ts): sem ele,
// `gmail-send` e `gmail-sync` ficavam publicadas como órfãs tendo chamador no front.
const RE_INVOCACAO = /\b(?:invoke(?:Edge)?|call\w*Function)\s*(?:<[\s\S]{0,400}?>)?\s*\(\s*(['"`])([\w.-]+)\1/g;

/** Linhas (1-based) de `arquivo` que invocam `nome`, inclusive com generic multi-linha. */
function linhasDaInvocacao(arquivo, nome) {
  const texto = fs.readFileSync(arquivo, 'utf8');
  const achadas = [];
  for (const m of texto.matchAll(RE_INVOCACAO)) {
    if (m[2] !== nome) continue;
    achadas.push(texto.slice(0, m.index + m[0].indexOf(m[2])).split('\n').length);
  }
  return achadas;
}

const linhasConfigSupabase = linhasDe(path.join(raiz, 'supabase/config.toml'));
const funcoesExternasConfig = new Map();
for (let i = 0; i < linhasConfigSupabase.length; i++) {
  const m = linhasConfigSupabase[i].match(/^\[functions\.([\w-]+)]$/);
  if (m) funcoesExternasConfig.set(m[1], `supabase/config.toml:${i + 1}`);
}

/** Chamadores reais de uma edge, no formato `arquivo:linha`. */
function chamadores(nome) {
  const doFront = [];
  const deOutraEdge = [];
  const deCron = [];
  const deConfig = [];
  for (const p of srcTs) {
    for (const linha of linhasDaInvocacao(p, nome)) doFront.push(`${relativo(p)}:${linha}`);
    const ls = linhasDe(p);
    for (let i = 0; i < ls.length; i++) {
      if (rota(nome).test(ls[i])) doFront.push(`${relativo(p)}:${i + 1}`);
    }
  }
  for (const p of funcoesTs) {
    if (relativo(p).startsWith(`supabase/functions/${nome}/`)) continue;
    for (const linha of linhasDaInvocacao(p, nome)) deOutraEdge.push(`${relativo(p)}:${linha}`);
    const ls = linhasForaDeComentario(p);
    for (let i = 0; i < ls.length; i++) {
      if (rota(nome).test(ls[i])) deOutraEdge.push(`${relativo(p)}:${i + 1}`);
    }
  }
  for (const p of migracoes) {
    const ls = linhasForaDeComentario(p);
    if (!ls.some((l) => CRON.test(l))) continue;   // arquivo sem agendador não prova cron
    let i = ls.findIndex((l) => rota(nome).test(l));
    if (i < 0) i = ls.findIndex((l) => !ehComentarioSql(l) && nomeCitado(nome).test(l));
    if (i >= 0) deCron.push(`${relativo(p)}:${i + 1}`);
  }
  if (funcoesExternasConfig.has(nome)) deConfig.push(funcoesExternasConfig.get(nome));
  return { doFront, deOutraEdge, deCron, deConfig };
}

function grupoPublicadoEsperado(c) {
  if (c.doFront.length > 0) return 'A';
  if (c.deOutraEdge.length > 0) return 'B';
  if (c.deCron.length > 0) return 'C';
  if (c.deConfig.length > 0) return 'D';
  return 'E';
}

const LACUNA_ORFA = 'sem chamador no repositório';

/** Lê um dos três documentos; sem ele o teste falha nomeando a lacuna 009-010 do plano. */
function lerDoc(nome) {
  const caminho = path.join(raiz, nome);
  assert.ok(fs.existsSync(caminho), `${nome} não existe (lacuna 009-010 do PLANO_100_ETAPAS_PARIDADE_V1_V3)`);
  return fs.readFileSync(caminho, 'utf8');
}

/** Linhas da tabela do ESTADO.md: | `edge` | grupo | âncora | */
function tabelaDoEstado() {
  return lerDoc('ESTADO.md').split('\n')
    .map((l) => l.match(/^\| `([\w.-]+)` \| ([A-E]) \| (.*) \|$/))
    .filter(Boolean)
    .map((m) => ({ edge: m[1], grupo: m[2], ancora: m[3] }));
}

test('ESTADO.md lista exatamente as edges que existem no repositório', () => {
  const linhasDaTabelaEstado = tabelaDoEstado();
  assert.ok(edgesReais.length > 0, 'nenhuma edge encontrada — o teste perdeu o alvo');
  const noDoc = linhasDaTabelaEstado.map((l) => l.edge);
  assert.equal(new Set(noDoc).size, noDoc.length, 'ESTADO.md tem edge repetida na tabela');
  for (const nome of edgesReais) {
    assert.ok(noDoc.includes(nome), `ESTADO.md não tem linha para a edge \`${nome}\` (rode a guarda de novo)`);
  }
  for (const nome of noDoc) {
    assert.ok(edgesReais.includes(nome), `ESTADO.md lista \`${nome}\`, que não é edge de supabase/functions/`);
  }
});

test('ESTADO.md cita só âncoras reais, e cada âncora contém a própria edge', () => {
  for (const linha of tabelaDoEstado()) {
    if (linha.ancora.includes(LACUNA_ORFA)) continue;
    const ancoras = [...linha.ancora.matchAll(/`([^`]+:\d+)`/g)].map((m) => m[1]);
    assert.ok(ancoras.length > 0, `\`${linha.edge}\` (grupo ${linha.grupo}) não tem âncora nem declara órfã`);
    for (const ancora of ancoras) {
      const [arquivo, numero] = ancora.split(/:(?=\d+$)/);
      const caminho = path.join(raiz, arquivo);
      assert.ok(fs.existsSync(caminho), `ESTADO.md cita \`${ancora}\` para \`${linha.edge}\`, arquivo que não existe`);
      const conteudo = linhasDe(caminho)[Number(numero) - 1] || '';
      assert.ok(
        conteudo.includes(linha.edge),
        `âncora desatualizada: ${ancora} não cita \`${linha.edge}\``,
      );
    }
  }
});

test('edge marcada como órfã (grupo E) realmente não tem chamador no repositório', () => {
  const tabela = tabelaDoEstado();
  const orfas = tabela.filter((l) => l.grupo === 'E');
  for (const linha of orfas) {
    const c = chamadores(linha.edge);
    assert.deepEqual(
      [c.doFront.length, c.deOutraEdge.length, c.deCron.length, c.deConfig.length],
      [0, 0, 0, 0],
      `\`${linha.edge}\` está marcada como órfã em ESTADO.md, mas tem chamador agora: ` +
        JSON.stringify([...c.doFront, ...c.deOutraEdge, ...c.deCron, ...c.deConfig]),
    );
  }
  for (const linha of tabela.filter((l) => l.grupo !== 'E')) {
    assert.ok(!linha.ancora.includes(LACUNA_ORFA), `\`${linha.edge}\` está no grupo ${linha.grupo} mas sem âncora`);
  }
});

test('ESTADO.md publica o grupo do primeiro chamador real na ordem A→B→C→D', () => {
  for (const linha of tabelaDoEstado()) {
    const c = chamadores(linha.edge);
    assert.equal(
      linha.grupo,
      grupoPublicadoEsperado(c),
      `grupo de \`${linha.edge}\` divergiu dos chamadores reais: ` +
        JSON.stringify({ A: c.doFront, B: c.deOutraEdge, C: c.deCron, D: c.deConfig }),
    );
  }
});

test('ESTADO.md mantém a lista de órfãs sincronizada com a tabela publicada', () => {
  const doc = lerDoc('ESTADO.md');
  assert.ok(doc.includes('existe em `supabase/functions/`'), 'ESTADO.md precisa limitar órfã ao que o repo comprova');
  assert.ok(!doc.includes('existe e é deployada'), 'ESTADO.md não pode afirmar deploy sem prova no repositório');
  // A lista de órfãs é comparada como CONJUNTO (linhas grupo E), nunca por contagem global:
  // assim duas entregas empilhadas não se invalidam só porque uma mexeu no resumo da outra.
  const tabela = tabelaDoEstado();
  const listaOrfas = [...doc.matchAll(/^- `([\w-]+)`$/gm)].map((m) => m[1]).sort();
  const orfasDaTabela = tabela.filter((l) => l.grupo === 'E').map((l) => l.edge).sort();
  assert.deepEqual(listaOrfas, orfasDaTabela, 'lista Órfãs de ESTADO.md divergiu das linhas grupo E');
});

// ------------------------------------------------------- views (FEATURE_REGISTRY.md)
const viewRouter = ler('src/pages/ViewRouter.tsx');
const lazyViews = ler('src/pages/lazyViews.ts');

const mapaDeComponentes = {};
for (const m of lazyViews.matchAll(
  /export const (\w+)\s*=\s*lazyWithRetry\((?:async\s*)?\(\)\s*=>\s*(?:\{[\s\S]*?await\s+)?import\('(@\/[^']+)'\)/g,
)) {
  mapaDeComponentes[m[1]] = m[2].replace('@/', 'src/');
}

const viewsReais = [];
const blocoMapa = viewRouter.match(/const VIEW_MAP[\s\S]*?\n};/);
for (const m of blocoMapa[0].matchAll(/'([\w-]+)':\s*Views\.(\w+)/g)) {
  viewsReais.push({ view: m[1], componente: m[2] });
}
const blocoEspeciais = viewRouter.match(/const SPECIAL_VIEWS[\s\S]*?\n};/);
for (const m of blocoEspeciais[0].matchAll(/'([\w-]+)':/g)) {
  const trecho = blocoEspeciais[0].split(`'${m[1]}':`)[1] || '';
  const componente = trecho.match(/Views\.(\w+)/);
  viewsReais.push({ view: m[1], componente: componente ? componente[1] : '?' });
}

const usaBanco = (texto) => /\.from\(|\.rpc\(|\binvoke\(/.test(texto);
const hooksImportados = (texto) =>
  [...texto.matchAll(/from '@\/(hooks|services|lib)\/([\w/.-]+)'/g)].map((m) => `src/${m[1]}/${m[2]}`);
const acharArquivo = (base) => {
  for (const c of [base, base + '.tsx', base + '.ts', base + '/index.ts', base + '/index.tsx']) {
    if (base && fs.existsSync(path.join(raiz, c)) && fs.statSync(path.join(raiz, c)).isFile()) return c;
  }
  return null;
};

/** Recalcula componente/arquivo/classificação de cada view, como o documento declara. */
function registroReal(view) {
  const arquivo = acharArquivo(mapaDeComponentes[view.componente] || '');
  if (!arquivo) return { componente: view.componente, arquivo: null, classe: 'Suggested', evid: null };
  let alvo = null;
  if (usaBanco(ler(arquivo))) alvo = arquivo;
  else {
    for (const hook of hooksImportados(ler(arquivo))) {
      const candidato = acharArquivo(hook);
      if (candidato && /\.(ts|tsx)$/.test(candidato) && usaBanco(ler(candidato))) {
        alvo = candidato;
        break;
      }
    }
  }
  return alvo
    ? { componente: view.componente, arquivo, classe: 'Full', evid: alvo }
    : { componente: view.componente, arquivo, classe: 'Partial', evid: arquivo };
}

/** Linhas da tabela do FEATURE_REGISTRY.md: | view | componente | arquivo | estado | evidência | */
function valorRegistroMarkdown(valor) {
  return valor === '—' ? null : valor.slice(1, -1);
}

function tabelaDoRegistro() {
  return lerDoc('FEATURE_REGISTRY.md').split('\n')
    .map((l) => l.match(/^\| `([\w-]+)` \| `(\w+)` \| (`[^`]+`|—) \| (Full|Partial|Suggested) \| (`[^`]+`|—) \|$/))
    .filter(Boolean)
    .map((m) => ({
      view: m[1],
      componente: m[2],
      arquivo: valorRegistroMarkdown(m[3]),
      classe: m[4],
      evid: valorRegistroMarkdown(m[5]),
    }));
}

test('FEATURE_REGISTRY.md lista exatamente as views do ViewRouter', () => {
  const linhasRegistro = tabelaDoRegistro();
  assert.ok(viewsReais.length > 0, 'nenhuma view encontrada — o teste perdeu o alvo');
  const noDoc = linhasRegistro.map((l) => l.view);
  assert.equal(new Set(noDoc).size, noDoc.length, 'FEATURE_REGISTRY.md repete uma view');
  const esperadas = viewsReais.map((v) => v.view).sort();
  assert.deepEqual(noDoc.slice().sort(), esperadas);
});

test('FEATURE_REGISTRY.md descreve componente, arquivo e classificação reais', () => {
  const doc = lerDoc('FEATURE_REGISTRY.md');
  assert.ok(
    doc.includes('não se resolve em `src/pages/lazyViews.ts`'),
    'a regra Suggested precisa descrever a classificação real da guarda',
  );
  assert.ok(!doc.includes('FallbackView'), 'FEATURE_REGISTRY.md não pode dizer que a guarda procura FallbackView');
  const linhasRegistro = tabelaDoRegistro();
  for (const linha of linhasRegistro) {
    const real = viewsReais.find((v) => v.view === linha.view);
    assert.ok(real, `\`${linha.view}\` está no registro mas não no ViewRouter`);
    assert.equal(linha.componente, real.componente, `componente de \`${linha.view}\` divergiu`);
    const calc = registroReal(real);
    assert.equal(linha.classe, calc.classe, `classificação de \`${linha.view}\` divergiu do código`);
    assert.equal(linha.arquivo, calc.arquivo, `arquivo de \`${linha.view}\` divergiu do código`);
    if (calc.classe === 'Suggested') {
      assert.equal(linha.evid, null, `view Suggested \`${linha.view}\` deve usar — na evidência`);
      continue;
    }
    assert.ok(
      fs.existsSync(path.join(raiz, linha.arquivo)),
      `FEATURE_REGISTRY.md aponta \`${linha.arquivo}\` para \`${linha.view}\`, que não existe`,
    );
    assert.ok(
      fs.existsSync(path.join(raiz, linha.evid)),
      `evidência \`${linha.evid}\` de \`${linha.view}\` não existe`,
    );
    assert.equal(linha.evid, calc.evid, `evidência de \`${linha.view}\` divergiu do código`);
  }
});

// --------------------------------------------- convenção de testes (TESTING_CONVENTION.md)
test('TESTING_CONVENTION.md aponta só para caminhos que existem', () => {
  const doc = lerDoc('TESTING_CONVENTION.md');
  assert.ok(doc.length > 500, 'TESTING_CONVENTION.md ficou vazio');
  const caminhos = [...doc.matchAll(/`((?:src|tests|scripts|e2e|supabase|\.github)\/[\w./*-]+)`/g)].map((m) => m[1]);
  assert.ok(caminhos.length > 0, 'nenhum caminho citado — o teste perdeu o alvo');
  for (const bruto of caminhos) {
    if (bruto.includes('*')) continue; // globos (ex.: scripts/ci/*.unit.mjs) não são arquivo
    assert.ok(fs.existsSync(path.join(raiz, bruto)), `TESTING_CONVENTION.md cita \`${bruto}\`, que não existe`);
  }
});

function comandoFoldedDaCi(ci, primeiraLinha) {
  const linhas = ci.split('\n');
  const indice = linhas.findIndex((l) => l.trim().startsWith(primeiraLinha));
  assert.notEqual(indice, -1, `ci.yml não tem mais o comando iniciado por \`${primeiraLinha}\``);
  let run = indice - 1;
  while (run >= 0 && !linhas[run].trim().startsWith('run:')) run--;
  assert.ok(run >= 0 && linhas[run].includes('>-'), `comando \`${primeiraLinha}\` não está em bloco run: >-`);
  const indentacao = linhas[indice].match(/^\s*/)[0].length;
  const partes = [];
  for (let i = indice; i < linhas.length; i++) {
    if (!linhas[i].trim()) continue;
    const atual = linhas[i].match(/^\s*/)[0].length;
    if (atual < indentacao) break;
    partes.push(linhas[i].trim());
  }
  return normalizaEspacos(partes.join(' '));
}

test('TESTING_CONVENTION.md descreve os runners reais (configs, scripts e CI)', async () => {
  const doc = lerDoc('TESTING_CONVENTION.md');
  const vitest = ler('vitest.config.ts');
  const contratos = ler('vitest.contracts.config.ts');
  const pacote = JSON.parse(ler('package.json'));
  const ci = ler('.github/workflows/ci.yml');

  // 1. unidade do app: glob do Vitest citado no doc == glob do arquivo
  const globApp = "src/**/*.{test,spec}.{ts,tsx}";
  assert.ok(vitest.includes(globApp), 'o include do vitest.config.ts mudou');
  assert.ok(doc.includes(globApp), `TESTING_CONVENTION.md não cita o glob real da suíte do app (${globApp})`);
  assert.ok(
    !doc.includes('Moram **ao lado do arquivo testado**'),
    'TESTING_CONVENTION.md não pode dizer que todo teste de src mora ao lado do arquivo testado',
  );

  // 2. contratos: o doc cita o glob real da config de contratos e o script certo
  if (doc.includes('tests/contracts/**/*.test.ts')) {
    assert.ok(contratos.includes('tests/contracts/**/*.test.ts'), 'o include da config de contratos mudou');
    assert.equal(pacote.scripts['test:contracts'], 'vitest run --config vitest.contracts.config.ts');
  } else {
    assert.fail('TESTING_CONVENTION.md não descreve a suíte de contratos (tests/contracts/**/*.test.ts)');
  }

  // 3. scripts do package.json citados no doc precisam existir de verdade
  for (const nome of ['test', 'test:contracts', 'test:e2e', 'test:coverage']) {
    assert.ok(pacote.scripts[nome], `package.json perdeu o script \`${nome}\``);
  }
  assert.equal(pacote.scripts.test, 'vitest run');
  assert.equal(pacote.scripts['test:e2e'], 'playwright test');

  // 4. os comandos de CI citados precisam estar no ci.yml, incluindo a linha completa de node:test.
  for (const trecho of [
    "deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1",
    "deno check --config scripts/ci/deno.json --frozen",
  ]) {
    assert.ok(ci.includes(trecho), `ci.yml não tem mais o passo \`${trecho}\``);
    assert.ok(doc.includes(trecho), `TESTING_CONVENTION.md não cita o passo real da CI: \`${trecho}\``);
  }
  const comandoNodeCi = comandoFoldedDaCi(ci, 'node --test scripts/ci/*.unit.mjs');
  const comandoNodeDoc = doc.match(/`(node --test scripts\/ci\/\*\.unit\.mjs[^`]*)`/);
  assert.ok(comandoNodeDoc, 'TESTING_CONVENTION.md não cita o comando node:test da CI');
  assert.equal(
    normalizaEspacos(comandoNodeDoc[1]),
    comandoNodeCi,
    'TESTING_CONVENTION.md divergiu da linha completa de node:test no ci.yml',
  );
  assert.ok(
    !doc.includes('a CI só varre `*.unit.mjs` em\n  `scripts/ci/`'),
    'TESTING_CONVENTION.md não pode reduzir a varredura da CI a scripts/ci/*.unit.mjs',
  );

  // 5. a camada Deno das edges: o doc precisa citar o glob de teste das edges que a CI usa
  assert.ok(ci.includes("git ls-files 'supabase/functions/**/*.test.ts'"), 'a CI perdeu o glob dos testes Deno');
  assert.ok(doc.includes('supabase/functions/**/*.test.ts'), 'TESTING_CONVENTION.md não cita os testes Deno das edges');

  // 6. a convenção de nome do diretório de contratos vale para todos os arquivos de lá
  const arquivosContrato = fs.readdirSync(path.join(raiz, 'tests/contracts'));
  assert.ok(arquivosContrato.length > 0, 'tests/contracts ficou vazio');
  for (const arquivo of arquivosContrato) {
    assert.match(arquivo, /\.test\.ts$/, `tests/contracts/${arquivo} não segue a convenção *.test.ts`);
  }

  // 7. quarentena do E2E: arquivo, campos e verificador citados no doc existem
  const { quarentena } = await import('../../e2e/quarantine.js');
  assert.ok(Array.isArray(quarentena), 'e2e/quarantine.js não exporta a lista `quarentena`');
  const verificador = ler('scripts/ci/check-quarantine.mjs');
  for (const campo of ['spec', 'motivo', 'issue', 'prazo']) {
    assert.ok(verificador.includes(`'${campo}'`), `check-quarantine.mjs não exige mais \`${campo}\``);
    assert.ok(doc.includes(`\`${campo}\``), `TESTING_CONVENTION.md não documenta o campo \`${campo}\` da quarentena`);
  }
  assert.ok(doc.includes('scripts/ci/check-quarantine.mjs'), 'TESTING_CONVENTION.md não cita o verificador da quarentena');

  // 8. a quarentena real respeita a convenção que o doc descreve (prazo em AAAA-MM-DD)
  for (const item of quarentena) {
    assert.match(item.prazo, /^\d{4}-\d{2}-\d{2}$/, `quarentena de ${item.spec} sem prazo ISO`);
  }
});
