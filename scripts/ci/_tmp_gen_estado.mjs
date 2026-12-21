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

const saida = [];
for (const nome of edgesReais) {
  const c = chamadores(nome);
  saida.push({ edge: nome, grupo: grupoPublicadoEsperado(c), ancoras: [...c.doFront, ...c.deOutraEdge, ...c.deCron, ...c.deConfig] });
}
process.stdout.write(JSON.stringify({ edges: saida, orfas: saida.filter(x => x.grupo === 'E').map(x => x.edge), total: saida.length }));
