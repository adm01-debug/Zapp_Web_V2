#!/usr/bin/env node
/**
 * Ronda diária: compara as mensagens de cliente da cópia do WhaTicket com as do Zapp e devolve o que
 * faltou, na hora original. Só existe enquanto o WhaTicket existir. Lê a cópia (nunca escreve nela) e não
 * usa chave de serviço nem acesso ao banco: mensagem vai por `import-recovered-messages`, arquivo por
 * `import-archived-media`, cada uma com o seu segredo.
 *
 *   MESSAGE_RECOVERY_SECRET=... MEDIA_ARCHIVE_IMPORT_SECRET=... SUPABASE_URL=... \
 *   node scripts/midia/vigia-diario.mjs --copia /pasta/whaticket --registro registro.jsonl \
 *     [--dias 3 | --desde 2026-12-10] [--limite 200] [--somente id1,id2] [--enviar]
 *
 * Sem --enviar só conta: abre a rodada, compara e não grava nem avisa. O relatório fecha a conta:
 * total = presentes + faltando + não conferidas; faltando = recuperadas + já existentes + pendentes.
 * O que a comparação não consegue apontar com certeza (foto no meio de outras, texto repetido em segundos)
 * fica pendente, com o identificador no registro (`em_duvida`): só entra se uma pessoa escolher em --somente.
 * Sai com erro se a cópia não estiver em dia, se algo ficou sem conferir ou por recuperar, ou se o aviso
 * aos administradores não puder ser gravado: quem agenda a ronda vê a falha.
 */
import { createHash } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGunzip, gunzipSync } from 'node:zlib';
import { importItem, signedHeaders } from './importar-do-arquivo.mjs';

const DAY = 86_400_000;
/** Mensagem que ainda pode estar a caminho não conta como falta. */
const SETTLE = 60 * 60_000;
/** Uma conversa vai inteira na comparação: em pedaços, a mesma mensagem do Zapp serviria de par duas vezes. */
const MAX_ITEMS = 3_000;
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

/** Número do WhatsApp e nome do contato de cada atendimento pedido. */
async function readTicketInfo(root, ids) {
  const info = new Map();
  const file = path.join(root, 'bruto', 'atendimentos.jsonl.gz');
  for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
    const ticket = line ? JSON.parse(line) : null;
    if (ticket && ids.has(ticket.id)) info.set(ticket.id, { own: ticket.connectionExternalId || null, name: ticket.contact?.name ?? null });
  }
  return info;
}

/**
 * Mensagens de cliente de conversas de pessoa no período, por conversa. Conversa ativa que não dá para
 * ler não some da conta: sai em `unread`, e as que não podem ser comparadas saem com `skip`.
 */
export async function readCopy(root, from, to) {
  const open = (file) => new DatabaseSync(path.join(root, 'estado', file), { readOnly: true });
  const tickets = open('estado.sqlite');
  const media = open('midia.sqlite');
  try {
    const active = tickets.prepare('select id, numero, erro from tickets where coalesce(grupo, 0) = 0 and novo_at >= ?').all(new Date(from).toISOString());
    const info = await readTicketInfo(root, new Set(active.map((ticket) => ticket.id)));
    const numbers = [...new Set([...info.values()].map((ticket) => ticket.own).filter(Boolean))];
    const findFile = media.prepare("select caminho, bytes, sha256, content_type from anexos where msg_id = ? and status = 'ok'");
    const byPhone = new Map();
    let unread = 0;
    for (const ticket of active) {
      const file = path.join(root, 'bruto', 'mensagens', `${ticket.id}.jsonl.gz`);
      let lines;
      try {
        if (ticket.erro || !existsSync(file)) throw new Error('sem arquivo');
        lines = gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
      } catch {
        unread += 1;
        continue;
      }
      const messages = lines.filter((m) => !m.fromMe && !m.isNote && Date.parse(m.createdAt) >= from && Date.parse(m.createdAt) < to)
        .map((m) => ({ raw: m, ...describeMessage(m), stored: findFile.get(m.id) ?? null }));
      if (messages.length === 0) continue;
      const phone = String(ticket.numero ?? '').replace(/\D/g, '');
      const { own = null, name = null } = info.get(ticket.id) ?? {};
      const skip = !/^\d{8,15}$/.test(phone) || !own;
      // Dois atendimentos do mesmo cliente são a mesma conversa no Zapp: comparados juntos.
      const key = skip ? `sem-numero:${ticket.id}` : phone;
      const conversation = byPhone.get(key) ?? { phone, name, skip, messages: [] };
      conversation.messages.push(...messages);
      byPhone.set(key, conversation);
    }
    const conversations = [...byPhone.values()].map((c) => ({
      ...c, skip: c.skip || c.messages.length > MAX_ITEMS,
      messages: c.messages.sort((a, b) => Date.parse(a.raw.createdAt) - Date.parse(b.raw.createdAt)),
    }));
    return { numbers, unread, conversations };
  } finally {
    tickets.close();
    media.close();
  }
}

/** Arquivo da cópia no formato do importar-do-arquivo.mjs, ligado a uma mensagem do Zapp. */
function fileItem(message, messageId) {
  const relative = String(message.stored.caminho).split('/midia/').at(-1);
  const extension = path.extname(relative).slice(1) || 'bin';
  const title = message.content.split('\n')[0];
  return {
    message_id: messageId, source: 'whaticket', source_id: message.raw.id, sha256: message.stored.sha256, bytes: message.stored.bytes, arquivo: relative,
    file_name: (message.type === 'document' && /\.\w{2,5}$/.test(title) ? title : `arquivo.${extension}`).slice(-200),
    mimetype: (message.stored.content_type ?? '').split(';')[0] || null,
  };
}

/** Chamada assinada à função das mensagens. Resposta sem corpo vira o código HTTP, nunca sucesso. */
export async function post(ctx, payload) {
  const body = JSON.stringify(payload);
  const response = await ctx.fetch(`${ctx.url}/functions/v1/import-recovered-messages`, {
    method: 'POST', headers: signedHeaders(ctx.secret, body, ctx.now?.()), body, signal: AbortSignal.timeout(120_000),
  });
  const result = await response.json().catch(() => ({}));
  return { code: response.status, ...result, status: result.status ?? `http_${response.status}` };
}

const FILE_DONE = new Set(['recuperado', 'ja_guardado']);

/** Uma rodada: abre, compara tudo, devolve o que falta. Devolve o relatório com a conta fechada. */
export async function watch(ctx, { root, from, now, limit = 200, only = null, log }) {
  const report = { total: 0, present: 0, missing: 0, not_checked: 0, recovered: 0, already: 0, pending: 0 };
  const files = { a_ligar: 0, ligados: 0, falharam: 0, em_duvida: 0 };
  const problems = [];
  const done = (runId = null) => ({ runId, files, report: { ...report, ...(problems.length > 0 ? { problem: problems.join('; ').slice(0, 200) } : {}) } });
  if (!copyIsFresh(root, now)) { problems.push('a cópia do WhaTicket não está em dia'); return done(); }

  const to = now - SETTLE;
  const { numbers, unread, conversations } = await readCopy(root, from, to);
  if (numbers.length !== 1) { problems.push(`a cópia tem ${numbers.length} números de WhatsApp, esperava 1`); return done(); }
  const opened = await post(ctx, {
    action: 'start', source: 'whaticket', source_phone: numbers[0], from: new Date(from).toISOString(), to: new Date(to).toISOString(), max_messages: limit,
  });
  if (opened.status !== 'aberta') { problems.push(`a rodada não abriu: ${opened.status}`); return done(); }
  const runId = opened.run_id;
  if (unread > 0) problems.push(`${unread} conversas ativas sem arquivo na cópia`);

  const toSave = [];
  const toAttach = [];
  for (const { phone, name, skip, messages } of conversations) {
    report.total += messages.length;
    if (skip) { report.not_checked += messages.length; continue; }
    const answer = await post(ctx, {
      action: 'check', run_id: runId, phone,
      items: messages.map((m) => ({
        source_id: m.raw.id, created_at: m.raw.createdAt, message_type: m.type, text_hash: textHash(m.raw.body), has_file: Boolean(m.stored?.sha256),
      })),
    }).catch((error) => ({ status: error?.name ?? 'sem_resposta' }));
    const byId = new Map(messages.map((m) => [m.raw.id, m]));
    if (answer.status !== 'comparado' || ![...answer.missing, ...answer.missing_doubtful, ...answer.without_file].every((m) => byId.has(m.source_id))) {
      report.not_checked += messages.length;
      await log({ comparacao: answer.status, mensagens: messages.length });
      continue;
    }
    const absent = answer.missing.length + answer.missing_doubtful.length;
    report.missing += absent;
    report.present += messages.length - absent;
    for (const { source_id: id } of answer.missing_doubtful) await log({ source_id: id, mensagem: 'em_duvida' });
    files.em_duvida += answer.doubtful;
    const chosen = answer.missing_doubtful.filter((m) => only?.has(m.source_id));
    for (const { source_id: id, paired_ids } of [...answer.missing, ...chosen]) toSave.push({ message: byId.get(id), phone, name, paired_ids });
    for (const { source_id: id, message_id } of answer.without_file) toAttach.push(fileItem(byId.get(id), message_id));
  }
  if (report.total === report.not_checked) problems.push('nenhuma mensagem foi conferida');
  report.pending = report.missing;

  const wanted = (id) => !only || only.has(id);
  const attach = async (item) => {
    files.a_ligar += 1;
    const result = await importItem({ url: ctx.url, secret: ctx.mediaSecret, root: path.join(root, 'midia'), send: true, fetch: ctx.fetch, now: ctx.now }, item)
      .catch((error) => ({ status: 'sem_resposta', detail: error?.name }));
    files[FILE_DONE.has(result.status) ? 'ligados' : 'falharam'] += 1;
    await log({ source_id: item.source_id, message_id: item.message_id, arquivo: result.status });
    return FILE_DONE.has(result.status);
  };

  if (ctx.send) {
    let failures = 0;
    for (const { message, phone, name, paired_ids } of toSave.filter((m) => wanted(m.message.raw.id)).slice(0, limit)) {
      const saved = await post(ctx, {
        action: 'message', run_id: runId, source_id: message.raw.id, phone, name: name?.slice(0, 200) ?? null, content: message.content,
        message_type: message.type, created_at: message.raw.createdAt, paired_ids,
      }).catch((error) => ({ status: error?.name ?? 'sem_resposta' }));
      await log({ source_id: message.raw.id, message_id: saved.message_id ?? null, mensagem: saved.status });
      const kind = { recuperada: 'recovered', ja_existe: 'already', ja_importada: 'already' }[saved.status];
      if (kind) { report[kind] += 1; report.pending -= 1; failures = 0; } else failures += 1;
      if (failures >= 3 || saved.code === 401 || saved.code === 503) { problems.push(`a gravação parou por ${saved.status}`); break; }
      // Só o arquivo da mensagem que acabou de entrar: o da que já existia não é assunto desta linha.
      if (saved.status === 'recuperada' && message.file && message.stored?.sha256) await attach(fileItem(message, saved.message_id));
    }
    let failedFiles = 0;
    for (const item of toAttach.filter((i) => wanted(i.source_id)).slice(0, limit)) {
      failedFiles = (await attach(item)) ? 0 : failedFiles + 1;
      if (failedFiles >= 3) break;
    }
    if (files.falharam > 0) problems.push(`${files.falharam} arquivos não foram ligados`);
  }
  return done(runId);
}

/** Encerra a rodada e avisa. Só devolve true quando alguém vai mesmo ficar sabendo. */
export async function announce(ctx, { runId, report }) {
  const answer = await post(ctx, runId ? { action: 'finish', run_id: runId, ...report } : { action: 'alert', problem: report.problem });
  return ['avisado', 'avisado_com_problema', 'nada_a_avisar'].includes(answer.status);
}

async function main() {
  const { values } = parseArgs({
    options: {
      copia: { type: 'string' }, registro: { type: 'string' }, dias: { type: 'string', default: '3' }, desde: { type: 'string' },
      limite: { type: 'string', default: '200' }, somente: { type: 'string' }, enviar: { type: 'boolean', default: false },
    },
  });
  if (!values.copia || !values.registro) throw new Error('informe --copia e --registro');
  const now = Date.now();
  const from = values.desde ? Date.parse(`${values.desde}T00:00:00-03:00`) : now - SETTLE - Number(values.dias) * DAY;
  if (!Number.isFinite(from) || from >= now - SETTLE || from < now - 60 * DAY) throw new Error('--dias ou --desde: use um período de até 60 dias');
  const limit = Number(values.limite);
  if (!Number.isInteger(limit) || limit < 1 || limit > 300) throw new Error('--limite precisa ser de 1 a 300');
  const { SUPABASE_URL: url = '', MESSAGE_RECOVERY_SECRET: secret = '', MEDIA_ARCHIVE_IMPORT_SECRET: mediaSecret = '' } = process.env;
  if (!url.startsWith('https://') || !secret || (values.enviar && !mediaSecret)) {
    throw new Error('faltam SUPABASE_URL, MESSAGE_RECOVERY_SECRET e, com --enviar, MEDIA_ARCHIVE_IMPORT_SECRET');
  }
  const ctx = { url: url.replace(/\/+$/, ''), secret, mediaSecret, send: values.enviar, fetch };
  const log = (entry) => appendFile(values.registro, `${JSON.stringify({ em: new Date().toISOString(), ...entry })}\n`);
  let result;
  try {
    result = await watch(ctx, { root: values.copia, from, now, limit, only: values.somente ? new Set(values.somente.split(',')) : null, log });
  } catch (error) {
    result = { runId: null, files: {}, report: { problem: `erro ${error?.name ?? ''} na ronda` } };
    console.error(`FALHOU: ${error?.message}`);
  }
  console.log(JSON.stringify({ enviar: values.enviar, ...result.report, arquivos: result.files }));
  await log({ ronda: result.runId, ...result.report, arquivos: result.files });
  const warned = values.enviar ? await announce(ctx, result).catch(() => false) : true;
  if (!warned) console.error('FALHOU: ninguém foi avisado');
  if (!warned || result.report.problem || result.report.not_checked > 0 || (values.enviar && result.report.pending > 0)) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => { console.error(`FALHOU: ${error.message}`); process.exitCode = 1; });
}
