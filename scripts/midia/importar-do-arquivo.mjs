#!/usr/bin/env node
/**
 * Devolve ao Zapp os arquivos que ele não guardou, a partir de uma cópia local (só leitura).
 * Conversa apenas com a função `import-archived-media`; não usa chave de serviço nem abre o conteúdo.
 *
 *   MEDIA_ARCHIVE_IMPORT_SECRET=... SUPABASE_URL=... \
 *   node scripts/midia/importar-do-arquivo.mjs --plano plano.jsonl --raiz /pasta/da/copia --registro registro.jsonl \
 *     [--limite 5] [--enviar]
 *
 * Sem --enviar só confere os arquivos do plano contra o disco. Plano: um JSON por linha com
 * message_id, source, source_id, sha256, bytes, arquivo (relativo à raiz), file_name e mimetype.
 * Linha com `mensagem` no lugar de message_id é mensagem que o Zapp nunca recebeu: ela entra
 * primeiro, na data original, e o arquivo (se houver) é ligado a ela.
 * Rodar de novo é seguro: a função responde "ja_guardado" para o que já voltou. Para na terceira
 * falha seguida e na primeira recusa de acesso.
 */
import { createHash, createHmac } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const MAX_BYTES = 100 * 1024 * 1024;
const FINISHED = new Set(['recuperado', 'ja_guardado', 'recuperada', 'ja_importada', 'ja_existe']);
/** Já estava lá: não gasta a cota do lote. */
const ALREADY = new Set(['ja_guardado', 'ja_importada', 'ja_existe']);

export async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** Caminho real do arquivo, sempre dentro da raiz da cópia. */
export async function resolveInside(root, relative) {
  const base = await realpath(root);
  const file = await realpath(path.resolve(base, relative));
  if (!file.startsWith(base + path.sep)) throw new Error('fora_da_copia');
  return file;
}

export function signedHeaders(secret, body, nowMs = Date.now()) {
  const timestamp = String(Math.floor(nowMs / 1000));
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return { 'content-type': 'application/json', 'x-timestamp': timestamp, 'x-webhook-signature': `sha256=${signature}` };
}

/** Confere tamanho e SHA-256 do arquivo no disco com o que o plano diz. */
export async function checkLocalFile(item, root) {
  try {
    const file = await resolveInside(root, item.arquivo);
    const { size } = await stat(file);
    if (size !== item.bytes) return { status: 'copia_com_outro_tamanho' };
    if (size > MAX_BYTES) return { status: 'acima_do_limite' };
    if ((await sha256File(file)) !== item.sha256) return { status: 'copia_com_outra_assinatura' };
    return { status: 'conferido', file };
  } catch (error) {
    return { status: error?.message === 'fora_da_copia' ? 'fora_da_copia' : 'arquivo_ausente_na_copia' };
  }
}

/** Chamada assinada à função. Resposta sem corpo vira o código HTTP, nunca sucesso. */
export async function postAction(ctx, payload) {
  const body = JSON.stringify(payload);
  const response = await ctx.fetch(`${ctx.url}/functions/v1/import-archived-media`, {
    method: 'POST', headers: signedHeaders(ctx.secret, body, ctx.now?.()), body, signal: AbortSignal.timeout(120_000),
  });
  const result = await response.json().catch(() => ({}));
  return { code: response.status, ...result, status: result.status ?? `http_${response.status}` };
}

function callFunction(ctx, action, item) {
  const { message_id, source, source_id, sha256, bytes, file_name, mimetype } = item;
  return postAction(ctx, action === 'message'
    ? { action, source, source_id, ...item.mensagem }
    : { action, message_id, source, source_id, sha256, bytes, file_name, mimetype: mimetype ?? null });
}

/**
 * Grava a mensagem que faltava e, se ela tiver arquivo, segue como qualquer outra. Arquivo que não pode
 * ir (grande demais, alterado na cópia) não segura a mensagem.
 */
async function importMessage(ctx, item) {
  const local = item.arquivo ? await checkLocalFile(item, ctx.root) : { status: 'conferido' };
  if (!ctx.send) return { status: local.status, code: 0 };
  const saved = await callFunction(ctx, 'message', item);
  // `ja_existe` é a mensagem que chegou pelo caminho normal: o arquivo dela não é assunto daqui.
  if (!item.arquivo || !['recuperada', 'ja_importada'].includes(saved.status)) return saved;
  if (local.status !== 'conferido') return { status: `mensagem_entrou_sem_arquivo:${local.status}`, code: 0, message_id: saved.message_id };
  const attached = await importItem(ctx, { ...item, mensagem: undefined, message_id: saved.message_id });
  return FINISHED.has(attached.status) ? saved : { ...attached, message_id: saved.message_id, status: `mensagem_entrou_sem_arquivo:${attached.status}` };
}

export async function importItem(ctx, item) {
  if (item.mensagem) return importMessage(ctx, item);
  const local = await checkLocalFile(item, ctx.root);
  if (!local.file || !ctx.send) return { status: local.status, code: 0 };
  const prepared = await callFunction(ctx, 'prepare', item);
  if (prepared.status === 'enviar') {
    if (new URL(prepared.upload_url).origin !== new URL(ctx.url).origin) return { status: 'endereco_de_envio_estranho', code: 0 };
    const upload = await ctx.fetch(prepared.upload_url, {
      method: 'PUT',
      headers: { 'content-type': prepared.content_type, 'content-length': String(item.bytes), 'cache-control': 'max-age=31536000' },
      body: Readable.toWeb(createReadStream(local.file)), duplex: 'half', signal: AbortSignal.timeout(600_000),
    });
    if (!upload.ok) return { status: `envio_recusado_${upload.status}`, code: upload.status };
  } else if (prepared.status !== 'ja_enviado') {
    return prepared;
  }
  return callFunction(ctx, 'confirm', item);
}

export async function runPlan(ctx, items, { limit = Infinity, log = async () => {} } = {}) {
  const totals = {};
  let failures = 0;
  let done = 0;
  for (const item of items) {
    if (done >= limit) break;
    let result;
    try {
      result = await importItem(ctx, item);
    } catch (error) {
      result = { status: 'sem_resposta', code: 0, detail: error?.name };
    }
    totals[result.status] = (totals[result.status] ?? 0) + 1;
    await log({ message_id: result.message_id ?? item.message_id ?? null, source_id: item.source_id, status: result.status, em: new Date().toISOString() });
    if (result.code === 401 || result.code === 503) return { totals, stopped: result.status };
    const ok = ctx.send ? FINISHED.has(result.status) : result.status === 'conferido';
    failures = ok ? 0 : failures + 1;
    if (failures >= 3) return { totals, stopped: 'tres_falhas_seguidas' };
    if (!ALREADY.has(result.status)) done += 1;
  }
  return { totals, stopped: null };
}

async function main() {
  const { values } = parseArgs({
    options: {
      plano: { type: 'string' }, raiz: { type: 'string' }, registro: { type: 'string' },
      limite: { type: 'string', default: '5' }, enviar: { type: 'boolean', default: false },
    },
  });
  if (!values.plano || !values.raiz || !values.registro) throw new Error('informe --plano, --raiz e --registro');
  const limit = Number(values.limite);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('--limite precisa ser um número inteiro');
  const { SUPABASE_URL: url = '', MEDIA_ARCHIVE_IMPORT_SECRET: secret = '' } = process.env;
  if (values.enviar && (!url.startsWith('https://') || !secret)) throw new Error('faltam SUPABASE_URL e MEDIA_ARCHIVE_IMPORT_SECRET');
  const items = (await readFile(values.plano, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const ctx = { url: url.replace(/\/+$/, ''), secret, root: values.raiz, send: values.enviar, fetch };
  const { totals, stopped } = await runPlan(ctx, items, {
    limit, log: (entry) => appendFile(values.registro, `${JSON.stringify(entry)}\n`),
  });
  console.log(JSON.stringify({ enviar: values.enviar, no_plano: items.length, resultado: totals, parou_por: stopped }));
  if (stopped) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => { console.error(`FALHOU: ${error.message}`); process.exitCode = 1; });
}
