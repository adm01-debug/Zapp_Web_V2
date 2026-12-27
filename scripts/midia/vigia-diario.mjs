#!/usr/bin/env node
/**
 * Ronda diária: compara as mensagens de cliente da cópia do WhaTicket com as do Zapp e devolve o que
 * faltou, na hora original. Só existe enquanto o WhaTicket existir. Lê a cópia (nunca escreve nela) e
 * fala apenas com a função `import-archived-media`; não usa chave de serviço nem acesso ao banco.
 *
 *   MEDIA_ARCHIVE_IMPORT_SECRET=... SUPABASE_URL=... ZAPP_CONNECTION_ID=... \
 *   node scripts/midia/vigia-diario.mjs --copia /pasta/whaticket --registro registro.jsonl [--dias 3] [--enviar]
 *
 * Sem --enviar só conta. Sai com erro se a cópia não estiver em dia, se algo falhar ou se o aviso aos
 * administradores não puder ser gravado: quem agenda a ronda vê a falha.
 */
import { createHash } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { postAction, runPlan } from './importar-do-arquivo.mjs';

const DAY = 86_400_000;
/** Mensagem que ainda pode estar a caminho não conta como falta. */
const SETTLE = 60 * 60_000;
const MEDIA = { image: '[Imagem]', audio: '[Áudio]', ptt: '[Áudio]', video: '[Vídeo]', document: '[Documento]' };

export const textHash = (text) => createHash('sha256').update((text ?? '').toLowerCase().replace(/\s+/g, '')).digest('hex');

const clock = (iso) => new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().replace(/^\d{4}-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2}).*/, '$2/$1 às $3');

/** Como a mensagem da cópia entra na conversa. O que não tem conteúdo vira uma linha com hora e motivo. */
export function describeMessage(message) {
  const body = (message.body ?? '').trim();
  const note = (reason) => ({ type: 'text', content: `[${reason}, ${clock(message.createdAt)}]`, file: false });
  if (message.isDeleted) return note('Mensagem apagada pelo cliente');
  const kind = message.mediaType ?? 'chat';
  if (kind === 'missed') return note('Mensagem que o WhatsApp não entregou');
  if (kind in MEDIA) return { type: kind === 'ptt' ? 'audio' : kind, content: body || MEDIA[kind], file: true };
  if (kind === 'viewOnce') return note('Visualização única, veja no celular');
  if (!body) return note('Mensagem recebida sem texto, veja no celular');
  return { type: 'text', content: kind === 'product' ? `[produto do catálogo]\n${body}` : body, file: false };
}

/**
 * A última rodada da cópia terminou certo e é de menos de um dia? O roteiro dela só acaba bem com estes
 * quatro sinais no registro; cópia velha ou pela metade mostraria tudo certo sem ter conferido nada.
 */
export function copyIsFresh(root, now) {
  const logs = readdirSync(root).filter((name) => /^rodada-\d{8}\.log$/.test(name)).sort();
  if (logs.length === 0) return false;
  const file = path.join(root, logs.at(-1));
  if (now - statSync(file).mtimeMs > DAY) return false;
  const text = readFileSync(file, 'utf8');
  // Duas rodadas no mesmo dia ficam no mesmo registro: vale o que veio depois do último início.
  const last = text.slice(Math.max(0, ...[...text.matchAll(/^== .* texto$/gm)].map((match) => match.index)));
  return ['texto rc=0', 'anexos rc=0', '"trocada": true'].every((sign) => last.includes(sign)) && / fim\s*$/.test(last);
}

/** Mensagens de cliente de conversas de pessoa no período, por conversa. */
export function readCopy(root, from, to) {
  const open = (file) => new DatabaseSync(path.join(root, 'estado', file), { readOnly: true });
  const tickets = open('estado.sqlite');
  const media = open('midia.sqlite');
  try {
    const findFile = media.prepare("select caminho, bytes, sha256, content_type from anexos where msg_id = ? and status = 'ok'");
    const conversations = [];
    for (const ticket of tickets.prepare('select id, numero from tickets where coalesce(grupo, 0) = 0 and novo_at >= ?').all(new Date(from).toISOString())) {
      const phone = String(ticket.numero ?? '').replace(/\D/g, '');
      const file = path.join(root, 'bruto', 'mensagens', `${ticket.id}.jsonl.gz`);
      if (phone.length < 8 || phone.length > 15 || !existsSync(file)) continue;
      const messages = gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
        .filter((m) => !m.fromMe && !m.isNote && Date.parse(m.createdAt) >= from && Date.parse(m.createdAt) < to);
      if (messages.length === 0) continue;
      conversations.push({
        phone,
        messages: messages.map((m) => ({ raw: m, ...describeMessage(m), stored: findFile.get(m.id) ?? null })),
      });
    }
    return conversations;
  } finally {
    tickets.close();
    media.close();
  }
}

/** Item do plano de envio, no mesmo formato do importar-do-arquivo.mjs. */
export function planItem(message, phone, connectionId, messageId) {
  const item = { source: 'whaticket', source_id: message.raw.id };
  if (message.file && message.stored?.sha256) {
    const relative = String(message.stored.caminho).split('/midia/').at(-1);
    const extension = path.extname(relative).slice(1) || 'bin';
    const named = message.type === 'document' && /\.\w{2,5}$/.test(message.content.split('\n')[0]);
    Object.assign(item, {
      sha256: message.stored.sha256, bytes: message.stored.bytes, arquivo: relative,
      file_name: (named ? message.content.split('\n')[0] : `arquivo.${extension}`).slice(-200),
      mimetype: (message.stored.content_type ?? '').split(';')[0] || null,
    });
  }
  if (messageId) return { ...item, message_id: messageId };
  return {
    ...item,
    mensagem: { connection_id: connectionId, phone, content: message.content, message_type: message.type, created_at: message.raw.createdAt },
  };
}

export async function watch(ctx, { root, days, now, log }) {
  const to = now - SETTLE;
  const report = {
    day: new Date(now - 3 * 3_600_000).toISOString().slice(0, 10), checked: 0, missing: 0, recovered: 0, failures: 0,
  };
  if (!copyIsFresh(root, now)) return { ...report, problem: 'a cópia do WhaTicket não está em dia' };

  const plan = [];
  let doubtful = 0;
  for (const { phone, messages } of readCopy(root, to - days * DAY, to)) {
    for (let i = 0; i < messages.length; i += 400) {
      const part = messages.slice(i, i + 400);
      const answer = await postAction(ctx, {
        action: 'check', source: 'whaticket', phone,
        items: part.map((m) => ({
          source_id: m.raw.id, created_at: m.raw.createdAt, message_type: m.type, text_hash: textHash(m.raw.body), has_file: Boolean(m.stored?.sha256),
        })),
      });
      if (answer.status !== 'comparado') return { ...report, problem: `a comparação respondeu ${answer.status}` };
      const byId = new Map(part.map((m) => [m.raw.id, m]));
      report.checked += part.length;
      report.missing += answer.missing.length;
      doubtful += answer.doubtful;
      for (const id of answer.missing) plan.push(planItem(byId.get(id), phone, ctx.connectionId));
      for (const { source_id: id, message_id: messageId } of answer.without_file) plan.push(planItem(byId.get(id), phone, ctx.connectionId, messageId));
    }
  }
  if (!ctx.send) return { ...report, plano: plan.length, em_duvida: doubtful };

  const outcome = await runPlan({ ...ctx, root: path.join(root, 'midia') }, plan, { log });
  const count = (...names) => names.reduce((sum, name) => sum + (outcome.totals[name] ?? 0), 0);
  const done = count('recuperada', 'ja_importada', 'ja_existe', 'recuperado', 'ja_guardado');
  report.recovered = Math.min(report.missing, count('recuperada', 'ja_importada', 'ja_existe'));
  report.failures = plan.length - done;
  if (outcome.stopped) report.problem = `o envio parou por ${outcome.stopped}`;
  return report;
}

/** Grava o aviso. Só devolve true quando alguém vai mesmo ficar sabendo. */
export async function announce(ctx, report) {
  const { plano: _plan, em_duvida: _doubt, ...numbers } = report;
  const answer = await postAction(ctx, { action: 'report', source: 'whaticket', ...numbers });
  return answer.status === 'avisado' || answer.status === 'nada_a_avisar';
}

async function main() {
  const { values } = parseArgs({
    options: {
      copia: { type: 'string' }, registro: { type: 'string' }, dias: { type: 'string', default: '3' }, enviar: { type: 'boolean', default: false },
    },
  });
  if (!values.copia || !values.registro) throw new Error('informe --copia e --registro');
  const days = Number(values.dias);
  if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error('--dias precisa ser de 1 a 30');
  const { SUPABASE_URL: url = '', MEDIA_ARCHIVE_IMPORT_SECRET: secret = '', ZAPP_CONNECTION_ID: connectionId = '' } = process.env;
  if (!url.startsWith('https://') || !secret || !connectionId) throw new Error('faltam SUPABASE_URL, MEDIA_ARCHIVE_IMPORT_SECRET e ZAPP_CONNECTION_ID');
  const ctx = { url: url.replace(/\/+$/, ''), secret, connectionId, send: values.enviar, fetch };
  const log = (entry) => appendFile(values.registro, `${JSON.stringify(entry)}\n`);
  let report;
  try {
    report = await watch(ctx, { root: values.copia, days, now: Date.now(), log });
  } catch (error) {
    report = {
      day: new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10), checked: 0, missing: 0, recovered: 0, failures: 1,
      problem: `erro ${error?.name ?? ''} na ronda`,
    };
    console.error(`FALHOU: ${error?.message}`);
  }
  console.log(JSON.stringify(report));
  await log({ em: new Date().toISOString(), ronda: report });
  const warned = values.enviar ? await announce(ctx, report).catch(() => false) : true;
  if (!warned) console.error('FALHOU: ninguém foi avisado');
  if (!warned || report.problem || report.failures > 0) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => { console.error(`FALHOU: ${error.message}`); process.exitCode = 1; });
}
