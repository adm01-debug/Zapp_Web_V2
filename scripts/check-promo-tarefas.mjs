#!/usr/bin/env node
/**
 * check-promo-tarefas — reprova edição local da cópia vendor do promo-tarefas.
 *
 * Roda na raiz de um sistema que recebeu a cópia (`node scripts/check-promo-tarefas.mjs`).
 * Lê `.promo-tarefas.lock` (gravado pelo `vendor-sync` do repositório-fonte),
 * recalcula o hash de cada pasta copiada e falha (saída 1) se qualquer arquivo
 * foi editado, criado ou apagado. Mudança no módulo só entra por PR em
 * adm01-debug/promo-tarefas e chega aqui por um novo `vendor-sync`.
 *
 * Com `--kit <raiz do promo-tarefas>` a conferência deixa de ser contra o
 * próprio lock e passa a ser contra o manifesto publicado da versão que o lock
 * declara (`manifesto/<versao>.json` no kit): reprova `hash_divergente
 * <arquivo>` quando a cópia não bate com o manifesto daquela versão, e
 * `kit_atrasado <versao do lock> < <versao do kit>` quando o kit já publicou
 * versão mais nova, nomeando os arquivos que mudaram. Só entram na conta as
 * pastas que este sistema recebeu (as do lock, escolhidas no `--pastas` do
 * vendor-sync): o que o kit publica e o sistema nunca copiou não é acusado.
 *
 *   node scripts/check-promo-tarefas.mjs [raiz-do-sistema] --kit <checkout do promo-tarefas>
 *
 * Este arquivo é copiado igual para cada sistema; não depende de nada além do Node.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NOME_DO_LOCK = '.promo-tarefas.lock';

/** Arquivos (caminho relativo com `/`, ordenados) de uma pasta, recursivo. */
export function listarArquivos(pasta) {
  const saida = [];
  const andar = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) andar(p);
      else if (e.isFile()) saida.push(path.relative(pasta, p).split(path.sep).join('/'));
    }
  };
  if (fs.existsSync(pasta)) andar(pasta);
  return saida.sort();
}

/** sha256 do conteúdo com fim de linha normalizado (CRLF do Windows não conta como edição). */
export function hashDoArquivo(caminho) {
  const texto = fs.readFileSync(caminho).toString('binary').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(texto, 'binary').digest('hex');
}

/** Hash por arquivo e hash da pasta inteira (nome + conteúdo de cada arquivo). */
export function hashDaPasta(pasta) {
  const arquivos = {};
  for (const rel of listarArquivos(pasta)) arquivos[rel] = hashDoArquivo(path.join(pasta, rel));
  const total = crypto.createHash('sha256');
  for (const [rel, h] of Object.entries(arquivos)) total.update(`${rel}\0${h}\n`);
  return { hash: total.digest('hex'), arquivos };
}

/** Compara a pasta com o que o lock registrou. Devolve a lista de problemas (vazia = ok). */
export function conferir(raizDoSistema) {
  const caminhoDoLock = path.join(raizDoSistema, NOME_DO_LOCK);
  if (!fs.existsSync(caminhoDoLock)) return [`${NOME_DO_LOCK} não encontrado em ${raizDoSistema}`];
  const lock = JSON.parse(fs.readFileSync(caminhoDoLock, 'utf8'));
  const problemas = [];
  for (const [nome, registro] of Object.entries(lock.pastas ?? {})) {
    const pasta = path.join(raizDoSistema, registro.destino);
    const atual = hashDaPasta(pasta);
    if (atual.hash === registro.hash) continue;
    const esperados = registro.arquivos ?? {};
    const daPasta = [];
    for (const [rel, h] of Object.entries(esperados)) {
      if (!(rel in atual.arquivos)) daPasta.push(`${registro.destino}/${rel}: apagado`);
      else if (atual.arquivos[rel] !== h) daPasta.push(`${registro.destino}/${rel}: editado`);
    }
    for (const rel of Object.keys(atual.arquivos)) {
      if (!(rel in esperados)) daPasta.push(`${registro.destino}/${rel}: criado fora do promo-tarefas`);
    }
    // Lock adulterado (lista de arquivos batendo, hash total não): ainda é reprovação.
    if (daPasta.length === 0) daPasta.push(`${nome}: hash diferente do lock (${registro.destino})`);
    problemas.push(...daPasta);
  }
  if (Object.keys(lock.pastas ?? {}).length === 0) problemas.push(`${NOME_DO_LOCK} sem pastas registradas`);
  return problemas;
}

/**
 * Compara a cópia com o manifesto publicado pelo kit, em vez do lock local.
 * `raizDoKit` é um checkout do adm01-debug/promo-tarefas.
 */
export function conferirContraManifesto(raizDoSistema, raizDoKit) {
  const caminhoDoLock = path.join(raizDoSistema, NOME_DO_LOCK);
  if (!fs.existsSync(caminhoDoLock)) return [`${NOME_DO_LOCK} não encontrado em ${raizDoSistema}`];
  const lock = JSON.parse(fs.readFileSync(caminhoDoLock, 'utf8'));
  const caminhoVersao = path.join(raizDoKit, 'VERSION');
  if (!fs.existsSync(caminhoVersao)) return [`kit_sem_version ${raizDoKit}`];
  const versaoDoKit = fs.readFileSync(caminhoVersao, 'utf8').trim();
  const doManifesto = (versao) => {
    const caminho = path.join(raizDoKit, 'manifesto', `${versao}.json`);
    return fs.existsSync(caminho) ? JSON.parse(fs.readFileSync(caminho, 'utf8')) : null;
  };
  const problemas = [];
  const daVersaoDoLock = doManifesto(lock.versao);
  if (!daVersaoDoLock) problemas.push(`manifesto_ausente ${lock.versao}`);

  // Só o que ESTE sistema recebeu: o manifesto publica todas as pastas do kit, e
  // conferir as que nunca foram copiadas acusaria "apagado na cópia" à toa.
  // Lock sem pastas registradas (formato antigo) não declara escopo: confere tudo.
  const recebidas = Object.keys(lock.pastas ?? {});
  const noEscopo = (origemRel) => recebidas.length === 0 || recebidas.includes(origemRel);
  // Pasta que o lock diz ter recebido e o manifesto não publica não passa calada.
  if (daVersaoDoLock) {
    for (const origemRel of recebidas) {
      if (!daVersaoDoLock.pastas?.[origemRel]) problemas.push(`pasta_ausente_no_manifesto ${origemRel}`);
    }
  }

  // A cópia tem de bater com o manifesto da versão que ela mesma declara.
  for (const [origemRel, registro] of Object.entries(daVersaoDoLock?.pastas ?? {})) {
    if (!noEscopo(origemRel)) continue;
    const pasta = path.join(raizDoSistema, registro.destino);
    const atual = hashDaPasta(pasta);
    for (const [rel, h] of Object.entries(registro.arquivos ?? {})) {
      if (!(rel in atual.arquivos)) problemas.push(`hash_divergente ${origemRel}/${rel} (apagado na cópia)`);
      else if (atual.arquivos[rel] !== h) problemas.push(`hash_divergente ${origemRel}/${rel}`);
    }
    for (const rel of Object.keys(atual.arquivos)) {
      if (!(rel in (registro.arquivos ?? {}))) problemas.push(`hash_divergente ${origemRel}/${rel} (criado na cópia)`);
    }
  }

  // E o kit não pode ter andado sem a cópia.
  if (lock.versao !== versaoDoKit) {
    const atrasados = [];
    const novo = doManifesto(versaoDoKit);
    for (const [origemRel, registro] of Object.entries(novo?.pastas ?? {})) {
      if (!noEscopo(origemRel)) continue;
      const antigo = daVersaoDoLock?.pastas?.[origemRel]?.arquivos ?? {};
      for (const [rel, h] of Object.entries(registro.arquivos ?? {})) {
        if (antigo[rel] !== h) atrasados.push(`${origemRel}/${rel}`);
      }
      for (const rel of Object.keys(antigo)) {
        if (!(rel in (registro.arquivos ?? {}))) atrasados.push(`${origemRel}/${rel} (saiu do kit)`);
      }
    }
    problemas.push(`kit_atrasado ${lock.versao} < ${versaoDoKit}${atrasados.length ? `: ${atrasados.join(', ')}` : ''}`);
  }
  return problemas;
}

const executadoDireto = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  const iKit = process.argv.indexOf('--kit');
  if (iKit !== -1 && (!process.argv[iKit + 1] || process.argv[iKit + 1].startsWith('--'))) {
    console.error('check-promo-tarefas: --kit pede o caminho de um checkout do adm01-debug/promo-tarefas.');
    console.error('uso: node scripts/check-promo-tarefas.mjs [raiz-do-sistema] --kit <checkout do promo-tarefas>');
    process.exit(2);
  }
  const raizDoKit = iKit === -1 ? null : path.resolve(process.argv[iKit + 1]);
  const posicional = process.argv.slice(2).find((a) => !a.startsWith('--') && a !== process.argv[iKit + 1]);
  const raiz = path.resolve(posicional ?? process.cwd());
  const problemas = raizDoKit ? conferirContraManifesto(raiz, raizDoKit) : conferir(raiz);
  if (problemas.length) {
    console.error('check-promo-tarefas: a cópia vendor do promo-tarefas foi alterada neste repositório.');
    for (const p of problemas) console.error(raizDoKit ? `ERRO ${p}` : `  - ${p}`);
    console.error('Mudança no módulo só por PR em adm01-debug/promo-tarefas + novo vendor-sync.');
    if (problemas.some((p) => p.startsWith('kit_atrasado'))) {
      const recebidas = Object.keys(JSON.parse(fs.readFileSync(path.join(raiz, NOME_DO_LOCK), 'utf8')).pastas ?? {});
      console.error(`kit_atrasado: o kit publicou versão mais nova que a cópia. Para atualizar, no checkout do kit (${raizDoKit}):`);
      console.error(`  node scripts/vendor-sync.mjs ${raiz}${recebidas.length ? ` --pastas=${recebidas.join(',')}` : ''}`);
    }
    process.exit(1);
  }
  const lock = JSON.parse(fs.readFileSync(path.join(raiz, NOME_DO_LOCK), 'utf8'));
  console.log(`check-promo-tarefas: ok (versão ${lock.versao}, commit ${lock.commit ?? 'desconhecido'})`);
}
