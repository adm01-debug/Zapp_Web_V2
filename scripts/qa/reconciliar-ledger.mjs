#!/usr/bin/env node
/**
 * Reconcilia o ledger `docs/pendencias/` com o código de hoje.
 *
 * O ledger nasceu de uma auditoria de 12/10/2026 e vários cards continuam abrindo com
 * "Falta: ligar" para componentes que outra sessão já ligou. Refazer esse trabalho custa
 * caro, então este script responde uma pergunta só, de forma mecânica e sem banco:
 *
 *   os arquivos que o card cita hoje têm consumidor fora de teste?
 *
 * - `LIGADO`  — todo arquivo citado é importado por algum arquivo de produção;
 * - `ORFAO`   — algum arquivo citado existe e não tem consumidor (trabalho real pendente);
 * - `SEM_REFERENCIA` — o card não cita arquivo nenhum (precisa de leitura humana).
 *
 * Não decide se o card está "entregue": isso continua sendo leitura humana. Ele só separa
 * os cards que ainda podem ter lacuna real dos que provavelmente só estão desatualizados.
 *
 * Uso:
 *   node scripts/qa/reconciliar-ledger.mjs            # markdown na saída padrão
 *   node scripts/qa/reconciliar-ledger.mjs --write     # grava docs/pendencias/_reconciliacao-ledger.md
 *   node scripts/qa/reconciliar-ledger.mjs --json      # resultado cru
 */
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = process.cwd();
const DIR_LEDGER = path.join(RAIZ, 'docs', 'pendencias');
const DIR_SRC = path.join(RAIZ, 'src');
const SAIDA_DOC = path.join(DIR_LEDGER, '_reconciliacao-ledger.md');

const EXT_CODIGO = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs']);
const EXT_ACEITAS = new Set([...EXT_CODIGO, '.sql', '.json', '.css']);
const IGNORAR_DIR = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

/** Estado do card, normalizado. */
export function normalizarEstado(linha) {
  const bruto = String(linha || '')
    .replace(/[*_~`]/g, '')
    .replace(/^[^A-Za-z\u00c0-\u017f]+/, '')
    .trim()
    .toUpperCase();
  if (!bruto) return 'DESCONHECIDO';
  if (bruto.includes('OBSOLET')) return 'OBSOLETO';
  if (bruto.includes('ENTREGUE') || bruto.includes('CONCLU') || bruto.includes('FEITO') || bruto.includes('RESOLVID')) {
    return 'ENTREGUE';
  }
  if (bruto.includes('PARCIAL')) return 'PARCIAL';
  if (bruto.includes('BLOQUEAD')) return 'BLOQUEADO';
  if (bruto.includes('IMPLEMENTADO')) return 'NAO_IMPLEMENTADO';
  return 'DESCONHECIDO';
}

export function estaAberto(estado) {
  return estado === 'PARCIAL' || estado === 'NAO_IMPLEMENTADO' || estado === 'BLOQUEADO' || estado === 'DESCONHECIDO';
}

/** Arquivos citados no corpo do card (caminho `src/...` ou nome de arquivo solto). */
export function extrairReferencias(texto) {
  const refs = new Set();
  const caminhos = texto.match(/\bsrc\/[\w\-./]+\.(?:tsx?|mjs|cjs|sql|json)\b/g) || [];
  for (const bruto of caminhos) {
    const semLinha = bruto.replace(/:\d+(?:-\d+)?.*$/, '');
    refs.add(semLinha);
  }
  const nomes = texto.match(/(?:^|[\s`(|])([A-Za-z][\w.-]*\.(?:tsx|ts|mjs|cjs))(?=[:`\s),.]|$)/gm) || [];
  for (const bruto of nomes) {
    const nome = bruto.replace(/^[\s`(|]+/, '').replace(/:.*$/, '');
    if (nome.startsWith('src/')) continue;
    refs.add(nome);
  }
  return [...refs].sort();
}

/** Card do ledger: estado, lacuna declarada e referências. */
export function parseCard(texto, arquivo = '') {
  const linhaEstado = texto.match(/^-\s*\*\*Estado\*\*:\s*(.+)$/m);
  const linhaFalta = texto.match(/^-\s*\*\*Falta\*\*:(.*?)(?:\n-|\n\n|\Z)/m);
  const falta = linhaFalta ? linhaFalta[1].replace(/\s+/g, ' ').trim() : '';
  return {
    arquivo,
    estado: normalizarEstado(linhaEstado ? linhaEstado[1] : ''),
    estadoBruto: (linhaEstado ? linhaEstado[1] : '').trim(),
    falta,
    refs: extrairReferencias(texto),
  };
}

function listarArquivos(dir, filtro = () => true) {
  const saida = [];
  const pilha = [dir];
  while (pilha.length) {
    const atual = pilha.pop();
    let entradas;
    try {
      entradas = fs.readdirSync(atual, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entrada of entradas) {
      if (IGNORAR_DIR.has(entrada.name)) continue;
      const completo = path.join(atual, entrada.name);
      if (entrada.isDirectory()) {
        pilha.push(completo);
      } else if (filtro(completo)) {
        saida.push(completo);
      }
    }
  }
  return saida.sort();
}

function eDeTeste(arquivo) {
  const rel = arquivo.split(path.sep).join('/');
  return (
    rel.includes('/__tests__/') ||
    rel.includes('/src/test/') ||
    /\.(test|spec)\./.test(rel) ||
    rel.endsWith('.d.ts')
  );
}

function resolverImportacao(spec, arquivoConsumidor) {
  let base;
  if (spec.startsWith('.')) {
    base = path.resolve(path.dirname(arquivoConsumidor), spec);
  } else if (spec.startsWith('@/')) {
    base = path.join(RAIZ, 'src', spec.slice(2));
  } else {
    return null;
  }
  const candidatos = [base];
  for (const ext of ['.ts', '.tsx', '.js', '.mjs', '.cjs']) candidatos.push(base + ext);
  for (const ext of ['.ts', '.tsx', '.js']) candidatos.push(path.join(base, 'index' + ext));
  for (const candidato of candidatos) {
    if (fs.existsSync(candidato) && fs.statSync(candidato).isFile()) return path.resolve(candidato);
  }
  return null;
}

const RE_IMPORT = [
  /\bfrom\s+['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

/** Mapa `arquivo produção -> consumidores`, só com imports estáticos/dinâmicos de produção. */
export function coletarConsumidores(dirSrc = DIR_SRC) {
  const consumidores = new Map();
  const arquivos = listarArquivos(dirSrc, (f) => EXT_CODIGO.has(path.extname(f)) && !eDeTeste(f));
  for (const arquivo of arquivos) {
    const texto = fs.readFileSync(arquivo, 'utf8');
    const specs = new Set();
    for (const re of RE_IMPORT) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(texto))) specs.add(m[1]);
    }
    for (const spec of specs) {
      const alvo = resolverImportacao(spec, arquivo);
      if (!alvo || alvo === arquivo) continue;
      if (!consumidores.has(alvo)) consumidores.set(alvo, new Set());
      consumidores.get(alvo).add(arquivo);
    }
  }
  return consumidores;
}

function indexarPorNome(dirSrc = DIR_SRC) {
  const porNome = new Map();
  for (const arquivo of listarArquivos(dirSrc, (f) => EXT_ACEITAS.has(path.extname(f)))) {
    const nome = path.basename(arquivo);
    if (!porNome.has(nome)) porNome.set(nome, []);
    porNome.get(nome).push(arquivo);
  }
  return porNome;
}

/** Classifica um card em LIGADO / ORFAO / SEM_REFERENCIA. */
export function classificarCard(card, contexto) {
  const { consumidores, porNome } = contexto;
  const analisados = [];
  for (const ref of card.refs) {
    let arquivo = null;
    if (ref.startsWith('src/')) {
      const absoluto = path.join(RAIZ, ref.split('/').join(path.sep));
      if (fs.existsSync(absoluto)) arquivo = path.resolve(absoluto);
    } else {
      const achados = porNome.get(ref) || [];
      if (achados.length === 1) arquivo = achados[0];
      else if (achados.length > 1) {
        analisados.push({ ref, arquivo: null, consumidores: 0, motivo: 'ambiguo' });
        continue;
      }
    }
    if (!arquivo) {
      analisados.push({ ref, arquivo: null, consumidores: 0, motivo: 'nao_encontrado' });
      continue;
    }
    const rel = path.relative(RAIZ, arquivo).split(path.sep).join('/');
    if (eDeTeste(arquivo)) {
      analisados.push({ ref, arquivo: rel, consumidores: 0, motivo: 'teste' });
      continue;
    }
    if (!rel.startsWith('src/') || !EXT_CODIGO.has(path.extname(arquivo))) {
      analisados.push({ ref, arquivo: rel, consumidores: 0, motivo: 'fora_de_src' });
      continue;
    }
    analisados.push({
      ref,
      arquivo: rel,
      consumidores: (consumidores.get(arquivo) || new Set()).size,
      motivo: 'ok',
    });
  }
  const vistos = new Set();
  const unicos = analisados.filter((a) => {
    const chave = a.arquivo || a.ref;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
  const avaliados = unicos.filter((a) => a.motivo === 'ok');
  let veredito;
  if (!avaliados.length) veredito = 'SEM_REFERENCIA';
  else if (avaliados.every((a) => a.consumidores > 0)) veredito = 'LIGADO';
  else veredito = 'ORFAO';
  return { ...card, analisados: unicos, veredito };
}

export function reconciliar(cards, contexto) {
  return cards.map((c) => classificarCard(c, contexto));
}

export function renderRelatorio(resultado) {
  const abertos = resultado.filter((c) => estaAberto(c.estado));
  const conta = (v) => abertos.filter((c) => c.veredito === v).length;
  const linhas = [];
  linhas.push('# Reconciliação do ledger com o código de hoje');
  linhas.push('');
  linhas.push('> Gerado por `node scripts/qa/reconciliar-ledger.mjs --write`. Não editar à mão.');
  linhas.push('');
  linhas.push('O ledger vem da auditoria de 12/10/2026. Muitos cards abrem com "Falta: ligar" para');
  linhas.push('componentes que outra sessão já ligou; outros citam arquivo que só existe no teste.');
  linhas.push('Este relatório responde só uma pergunta mecânica: **os arquivos que o card cita têm');
  linhas.push('consumidor fora de teste hoje?** Ele não decide se o card está entregue.');
  linhas.push('');
  linhas.push(`- Cards no ledger: **${resultado.length}**`);
  linhas.push(`- Cards abertos (PARCIAL / NÃO IMPLEMENTADO / BLOQUEADO / sem estado): **${abertos.length}**`);
  linhas.push(`- Abertos com todo arquivo citado já consumido (\`LIGADO\`): **${conta('LIGADO')}**`);
  linhas.push(`- Abertos com arquivo citado sem consumidor (\`ORFAO\`): **${conta('ORFAO')}**`);
  linhas.push(`- Abertos sem arquivo citado (\`SEM_REFERENCIA\`): **${conta('SEM_REFERENCIA')}**`);
  linhas.push('');
  linhas.push('## Órfãos reais (arquivo citado sem consumidor fora de teste)');
  linhas.push('');
  const orfaos = abertos.filter((c) => c.veredito === 'ORFAO');
  if (!orfaos.length) {
    linhas.push('Nenhum.');
  } else {
    linhas.push('| Card | Estado | Arquivo sem consumidor | Consumidores |');
    linhas.push('| --- | --- | --- | --- |');
    for (const card of orfaos) {
      const pendentes = card.analisados.filter((a) => a.motivo === 'ok' && a.consumidores === 0);
      const lista = pendentes.map((a) => `\`${a.arquivo}\``).join('<br>');
      linhas.push(`| [${card.arquivo}](./${card.arquivo}.md) | ${card.estado} | ${lista} | 0 |`);
    }
  }
  linhas.push('');
  linhas.push('Ponto de entrada (`src/main.tsx`) e arquivo carregado por caminho dinâmico aparecem');
  linhas.push('como órfão sem serem: confira o card antes de tratar a linha como lacuna.');
  linhas.push('');
  linhas.push('## Como usar esta lista');
  linhas.push('');
  linhas.push('O restante está no resultado cru, para não inchar este arquivo:');
  linhas.push('');
  linhas.push('```bash');
  linhas.push('node scripts/qa/reconciliar-ledger.mjs --json > /tmp/ledger.json');
  linhas.push('```');
  linhas.push('');
  linhas.push(`- \`LIGADO\` (${conta('LIGADO')} cards): todo arquivo citado já é importado por código de produção.`);
  linhas.push('  Antes de refazer o item, leia o card: provavelmente a lacuna declarada já foi entregue.');
  linhas.push(`- \`SEM_REFERENCIA\` (${conta('SEM_REFERENCIA')} cards): não citam arquivo; exigem leitura humana.`);
  linhas.push('');
  return linhas.join('\n');
}

function principal(argv) {
  const cards = listarArquivos(DIR_LEDGER, (f) => f.endsWith('.md'))
    .filter((f) => !path.basename(f).startsWith('_'))
    .map((f) => parseCard(fs.readFileSync(f, 'utf8'), path.basename(f, '.md')))
    .filter((card) => card.estado !== 'DESCONHECIDO');
  const contexto = { consumidores: coletarConsumidores(), porNome: indexarPorNome() };
  const resultado = reconciliar(cards, contexto);
  if (argv.includes('--json')) {
    process.stdout.write(JSON.stringify(resultado.map(({ analisados, ...resto }) => ({ ...resto, analisados })), null, 2) + '\n');
    return;
  }
  const relatorio = renderRelatorio(resultado);
  if (argv.includes('--write')) {
    fs.writeFileSync(SAIDA_DOC, relatorio + '\n', 'utf8');
    process.stdout.write(`escrito em ${path.relative(RAIZ, SAIDA_DOC)}\n`);
    return;
  }
  process.stdout.write(relatorio + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fs.realpathSync(new URL(import.meta.url)))) {
  principal(process.argv.slice(2));
}
