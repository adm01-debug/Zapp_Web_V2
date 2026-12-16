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

const executadoDireto = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  const raiz = path.resolve(process.argv[2] ?? process.cwd());
  const problemas = conferir(raiz);
  if (problemas.length) {
    console.error('check-promo-tarefas: a cópia vendor do promo-tarefas foi alterada neste repositório.');
    for (const p of problemas) console.error(`  - ${p}`);
    console.error('Mudança no módulo só por PR em adm01-debug/promo-tarefas + novo vendor-sync.');
    process.exit(1);
  }
  const lock = JSON.parse(fs.readFileSync(path.join(raiz, NOME_DO_LOCK), 'utf8'));
  console.log(`check-promo-tarefas: ok (versão ${lock.versao}, commit ${lock.commit ?? 'desconhecido'})`);
}
