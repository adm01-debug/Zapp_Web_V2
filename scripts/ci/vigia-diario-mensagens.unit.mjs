// Ronda diária: compara a cópia do WhaTicket com o Zapp, devolve o que falta e nunca fica calada
// quando não conseguiu conferir.
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { announce, copyIsFresh, describeMessage, watch } from '../midia/vigia-diario.mjs';

const AGORA = Date.parse('2026-12-23T12:00:00Z');
const RODADA = '== 2026-12-23 08:00:00 texto\ntexto rc=0\n== 2026-12-23 08:01:00 anexos\n{"timelines": {"trocada": true}}\nanexos rc=0\n== 2026-12-23 08:09:00 fim\n';
const msg = (id, hora, resto = {}) => ({ id, createdAt: `2026-12-22T${hora}.000Z`, body: `texto ${id}`, fromMe: false, isNote: false, isDeleted: false, mediaType: 'chat', ...resto });

function copia(t, conversas, registro = RODADA) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'whaticket-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const pasta of ['estado', 'bruto/mensagens', 'midia']) mkdirSync(path.join(root, pasta), { recursive: true });
  const tickets = new DatabaseSync(path.join(root, 'estado/estado.sqlite'));
  tickets.exec('create table tickets (id text primary key, numero text, grupo int, novo_at text)');
  const media = new DatabaseSync(path.join(root, 'estado/midia.sqlite'));
  media.exec('create table anexos (msg_id text primary key, caminho text, bytes int, sha256 text, content_type text, status text)');
  for (const [id, { numero, grupo = 0, mensagens }] of Object.entries(conversas)) {
    tickets.prepare('insert into tickets values (?, ?, ?, ?)').run(id, numero, grupo, '2026-12-22T23:00:00.000Z');
    writeFileSync(path.join(root, 'bruto/mensagens', `${id}.jsonl.gz`), gzipSync(mensagens.map((m) => JSON.stringify(m)).join('\n')));
    for (const m of mensagens.filter((x) => x.arquivo)) {
      const dados = Buffer.from(m.arquivo);
      writeFileSync(path.join(root, 'midia', `${m.id}.pdf`), dados);
      media.prepare('insert into anexos values (?, ?, ?, ?, ?, ?)')
        .run(m.id, `/mnt/d/WhaTicket/midia/${m.id}.pdf`, dados.length, createHash('sha256').update(dados).digest('hex'), 'application/pdf', 'ok');
    }
  }
  tickets.close(); media.close();
  if (registro) { writeFileSync(path.join(root, 'rodada-20261223.log'), registro); utimesSync(path.join(root, 'rodada-20261223.log'), AGORA / 1000 - 60, AGORA / 1000 - 60); }
  return root;
}

function funcao({ faltam = [], semArquivo = [], responde = {} } = {}) {
  const pedidos = [];
  const fetchFalso = async (url, opcoes) => {
    if (opcoes.method === 'PUT') { for await (const _ of opcoes.body); pedidos.push({ action: 'PUT' }); return new Response('{}'); }
    const corpo = JSON.parse(opcoes.body); pedidos.push(corpo);
    const r = responde[corpo.action] ?? {
      check: () => [{ status: 'comparado', missing: corpo.items?.map((i) => i.source_id).filter((id) => faltam.includes(id)), without_file: semArquivo.filter((s) => corpo.items?.some((i) => i.source_id === s.source_id)), doubtful: 0 }],
      message: () => [{ status: 'recuperada', message_id: `n-${corpo.source_id}` }],
      prepare: () => [{ status: 'enviar', upload_url: 'https://p.supabase.co/storage/v1/x', content_type: 'application/pdf' }],
      confirm: () => [{ status: 'recuperado' }],
      report: () => [{ status: 'avisado' }],
    }[corpo.action];
    const [json, status = 200] = r(corpo);
    return new Response(JSON.stringify(json), { status });
  };
  return { pedidos, ctx: { url: 'https://p.supabase.co', secret: 's', connectionId: 'con1', send: true, fetch: fetchFalso } };
}
const ronda = (ctx, root) => watch(ctx, { root, days: 3, now: AGORA, log: async () => {} });

test('devolve a mensagem e o arquivo que faltam, sem mandar texto na comparação', async (t) => {
  const root = copia(t, {
    c1: { numero: '5511988887777', mensagens: [msg('a', '18:00:00'), msg('b', '18:01:00'), msg('d', '18:02:00', { mediaType: 'document', body: 'arte.pdf', arquivo: '%PDF 1' }), msg('nosso', '18:03:00', { fromMe: true })] },
    c2: { numero: '5562977776666', mensagens: [msg('e', '19:00:00', { mediaType: 'document', body: '', arquivo: '%PDF 2' })] },
    grupo: { numero: '5562-120363', grupo: 1, mensagens: [msg('g', '19:00:00')] },
  });
  const { ctx, pedidos } = funcao({ faltam: ['b', 'd'], semArquivo: [{ source_id: 'e', message_id: 'm-e' }] });
  assert.deepEqual(await ronda(ctx, root), { day: '2026-12-23', checked: 4, missing: 2, recovered: 2, failures: 0 });
  const comparacoes = pedidos.filter((p) => p.action === 'check');
  assert.equal(JSON.stringify(comparacoes).includes('texto'), false);
  assert.deepEqual(comparacoes.map((p) => p.items.map((i) => i.source_id)), [['a', 'b', 'd'], ['e']]);
  const mensagens = pedidos.filter((p) => p.action === 'message');
  assert.deepEqual(mensagens.map((m) => [m.source_id, m.phone, m.content, m.created_at]), [
    ['b', '5511988887777', 'texto b', '2026-12-22T18:01:00.000Z'], ['d', '5511988887777', 'arte.pdf', '2026-12-22T18:02:00.000Z'],
  ]);
  assert.deepEqual(pedidos.filter((p) => p.action === 'confirm').map((p) => p.message_id), ['n-d', 'm-e']);
});

test('sem --enviar só conta', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: [msg('a', '18:00:00')] } });
  const { ctx, pedidos } = funcao({ faltam: ['a'] });
  assert.deepEqual(await ronda({ ...ctx, send: false }, root), { day: '2026-12-23', checked: 1, missing: 1, recovered: 0, failures: 0, plano: 1, em_duvida: 0 });
  assert.deepEqual(pedidos.map((p) => p.action), ['check']);
});

test('cópia que não terminou, velha ou ausente não passa por "tudo certo"', async (t) => {
  const uma = { c1: { numero: '5511988887777', mensagens: [msg('a', '18:00:00')] } };
  const { ctx, pedidos } = funcao();
  for (const registro of [null, RODADA.replace('anexos rc=0', 'anexos rc=1'), RODADA.replace(/== .* fim\n/, ''), `${RODADA}== 2026-12-23 09:00:00 texto\ntexto rc=0\n`]) {
    assert.match((await ronda(ctx, copia(t, uma, registro))).problem, /não está em dia/);
  }
  const root = copia(t, uma);
  assert.equal(copyIsFresh(root, AGORA), true);
  assert.equal(copyIsFresh(root, AGORA + 86_400_000), false);
  appendFileSync(path.join(root, 'rodada-20261223.log'), RODADA);
  assert.equal(copyIsFresh(root, Date.now()), true);
  assert.equal(pedidos.length, 0);
});

test('envio que falha e comparação que falha viram problema, nunca silêncio', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: ['a', 'b', 'c', 'd'].map((id, i) => msg(id, `18:0${i}:00`)) } });
  const recusa = funcao({ faltam: ['a', 'b', 'c', 'd'], responde: { message: () => [{ error: 'x' }, 500] } });
  const r = await ronda(recusa.ctx, root);
  assert.deepEqual([r.missing, r.recovered, r.failures, r.problem], [4, 0, 4, 'o envio parou por tres_falhas_seguidas']);
  const fora = funcao({ responde: { check: () => [{ status: 'desligada' }, 503] } });
  assert.equal((await ronda(fora.ctx, root)).problem, 'a comparação respondeu desligada');
});

test('só conta como avisado quando o aviso foi gravado', async () => {
  const report = { day: '2026-12-23', checked: 1, missing: 1, recovered: 1, failures: 0, plano: 1, em_duvida: 0 };
  const boa = funcao();
  assert.equal(await announce(boa.ctx, report), true);
  assert.deepEqual(boa.pedidos[0], { action: 'report', source: 'whaticket', day: '2026-12-23', checked: 1, missing: 1, recovered: 1, failures: 0 });
  assert.equal(await announce(funcao({ responde: { report: () => [{ status: 'ninguem_avisado' }, 500] } }).ctx, report), false);
});

test('o que não tem conteúdo entra com a hora e o motivo', () => {
  const texto = (resto) => describeMessage(msg('x', '18:47:46', resto)).content;
  assert.equal(texto({ isDeleted: true }), '[Mensagem apagada pelo cliente, 22/12 às 15:47:46]');
  assert.equal(texto({ mediaType: 'missed', body: null }), '[Mensagem que o WhatsApp não entregou, 22/12 às 15:47:46]');
  assert.equal(texto({ body: ' ' }), '[Mensagem recebida sem texto, veja no celular, 22/12 às 15:47:46]');
  assert.equal(texto({ mediaType: 'product', body: 'Caneca' }), '[produto do catálogo]\nCaneca');
  assert.deepEqual(describeMessage(msg('x', '18:00:00', { mediaType: 'ptt', body: '' })), { type: 'audio', content: '[Áudio]', file: true });
});
