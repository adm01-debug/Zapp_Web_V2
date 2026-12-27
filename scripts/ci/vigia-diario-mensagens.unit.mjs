// Ronda diária: compara a cópia do WhaTicket com o Zapp, devolve o que falta e nunca fica calada
// quando não conseguiu conferir.
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { announce, copyIsFresh, describeMessage, watch } from '../midia/vigia-diario.mjs';

const AGORA = Date.parse('2026-12-23T12:00:00Z');
const RODADA = '== 2026-12-23 08:00:00 texto\ntexto rc=0\n== 2026-12-23 08:01:00 anexos\n{"timelines": {"trocada": true}}\nanexos rc=0\n== 2026-12-23 08:09:00 fim\n';
const msg = (id, hora, resto = {}) => ({ id, createdAt: `2026-12-22T${hora}.000Z`, body: `texto ${id}`, fromMe: false, isNote: false, isDeleted: false, mediaType: 'chat', ...resto });

const NUMERO = '551140000000';
function copia(t, conversas, registro = RODADA) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'whaticket-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const pasta of ['estado', 'bruto/mensagens', 'midia']) mkdirSync(path.join(root, pasta), { recursive: true });
  const tickets = new DatabaseSync(path.join(root, 'estado/estado.sqlite'));
  tickets.exec('create table tickets (id text primary key, numero text, grupo int, novo_at text, erro text)');
  const atendimentos = [];
  const media = new DatabaseSync(path.join(root, 'estado/midia.sqlite'));
  media.exec('create table anexos (msg_id text primary key, caminho text, bytes int, sha256 text, content_type text, status text)');
  for (const [id, { numero, grupo = 0, mensagens, conexao = NUMERO, semArquivo = false }] of Object.entries(conversas)) {
    tickets.prepare('insert into tickets values (?, ?, ?, ?, null)').run(id, numero, grupo, '2026-12-22T23:00:00.000Z');
    atendimentos.push(JSON.stringify({ id, connectionExternalId: conexao, contact: { name: `Nome ${id}` } }));
    if (semArquivo) continue;
    writeFileSync(path.join(root, 'bruto/mensagens', `${id}.jsonl.gz`), gzipSync(mensagens.map((m) => JSON.stringify(m)).join('\n')));
    for (const m of mensagens.filter((x) => x.arquivo)) {
      const dados = Buffer.from(m.arquivo);
      writeFileSync(path.join(root, 'midia', `${m.id}.pdf`), dados);
      media.prepare('insert into anexos values (?, ?, ?, ?, ?, ?)')
        .run(m.id, `/mnt/d/WhaTicket/midia/${m.id}.pdf`, dados.length, createHash('sha256').update(dados).digest('hex'), 'application/pdf', 'ok');
    }
  }
  tickets.close(); media.close();
  writeFileSync(path.join(root, 'bruto/atendimentos.jsonl.gz'), gzipSync(atendimentos.join('\n')));
  if (registro) { writeFileSync(path.join(root, 'rodada-20261223.log'), registro); utimesSync(path.join(root, 'rodada-20261223.log'), AGORA / 1000 - 60, AGORA / 1000 - 60); }
  return root;
}

const RUN = '11111111-1111-4111-8111-111111111111';
function funcao({ faltam = [], duvidosas = [], semArquivo = [], responde = {} } = {}) {
  const pedidos = [];
  const fetchFalso = async (url, opcoes) => {
    if (opcoes.method === 'PUT') { for await (const _ of opcoes.body); pedidos.push({ action: 'PUT' }); return new Response('{}'); }
    const corpo = JSON.parse(opcoes.body);
    pedidos.push(corpo);
    const { 'x-timestamp': hora, 'x-webhook-signature': assinatura } = opcoes.headers;
    const segredo = url.endsWith('/import-recovered-messages') ? 'das-mensagens' : 'da-midia';
    assert.equal(assinatura, `sha256=${createHmac('sha256', segredo).update(`${hora}.${opcoes.body}`).digest('hex')}`);
    const r = responde[corpo.action] ?? {
      start: () => [{ status: 'aberta', run_id: RUN }],
      check: () => [{
        status: 'comparado', doubtful: 0,
        missing: corpo.items?.map((i) => i.source_id).filter((id) => faltam.includes(id)).map((source_id) => ({ source_id, paired_ids: ['par'] })),
        missing_doubtful: corpo.items?.map((i) => i.source_id).filter((id) => duvidosas.includes(id)).map((source_id) => ({ source_id, paired_ids: ['par'] })),
        without_file: semArquivo.filter((x) => corpo.items?.some((i) => i.source_id === x.source_id)),
      }],
      message: () => [{ status: 'recuperada', message_id: `n-${corpo.source_id}` }],
      prepare: () => [{ status: 'enviar', upload_url: 'https://p.supabase.co/storage/v1/x', content_type: 'application/pdf' }],
      confirm: () => [{ status: 'recuperado' }],
      finish: () => [{ status: 'avisado' }],
      alert: () => [{ status: 'avisado_com_problema' }],
    }[corpo.action];
    const [json, status = 200] = r(corpo);
    return new Response(JSON.stringify(json), { status });
  };
  return { pedidos, de: (action) => pedidos.filter((p) => p.action === action), ctx: { url: 'https://p.supabase.co', secret: 'das-mensagens', mediaSecret: 'da-midia', send: true, fetch: fetchFalso } };
}
const ronda = (ctx, root, resto = {}) => watch(ctx, { root, from: AGORA - 3 * 86_400_000, now: AGORA, log: async () => {}, ...resto });
const soma = (r) => { assert.equal(r.total, r.present + r.missing + r.not_checked); assert.equal(r.missing, r.recovered + r.already + r.pending); return r; };
const uma = (id = 'a', resto = {}) => ({ c1: { numero: '5511988887777', mensagens: [msg(id, '18:00:00')], ...resto } });

test('devolve a mensagem e o arquivo que faltam, sem mandar texto na comparação', async (t) => {
  const root = copia(t, {
    c1: { numero: '5511988887777', mensagens: [msg('a', '18:00:00'), msg('b', '18:01:00'), msg('d', '18:02:00', { mediaType: 'document', body: 'arte.pdf', arquivo: '%PDF 1' }), msg('nosso', '18:03:00', { fromMe: true })] },
    c2: { numero: '5562977776666', mensagens: [msg('e', '19:00:00', { mediaType: 'document', body: '', arquivo: '%PDF 2' })] },
    grupo: { numero: '5562-120363', grupo: 1, mensagens: [msg('g', '19:00:00')] },
  });
  const f = funcao({ faltam: ['b', 'd'], semArquivo: [{ source_id: 'e', message_id: 'm-e' }] });
  const fim = await ronda(f.ctx, root);
  assert.deepEqual(soma(fim.report), { total: 4, present: 2, missing: 2, not_checked: 0, recovered: 2, already: 0, pending: 0 });
  assert.deepEqual(fim.files, { a_ligar: 2, ligados: 2, falharam: 0, em_duvida: 0 });
  assert.deepEqual(f.de('start')[0], {
    action: 'start', source: 'whaticket', source_phone: NUMERO, from: '2026-12-20T12:00:00.000Z', to: '2026-12-23T11:00:00.000Z', max_messages: 200,
  });
  assert.equal(JSON.stringify(f.de('check')).includes('texto'), false);
  assert.deepEqual(f.de('check').map((p) => p.items.map((i) => i.source_id)), [['a', 'b', 'd'], ['e']]);
  assert.deepEqual(f.de('message').map((m) => [m.run_id, m.source_id, m.phone, m.name, m.content, m.created_at, m.paired_ids]), [
    [RUN, 'b', '5511988887777', 'Nome c1', 'texto b', '2026-12-22T18:01:00.000Z', ['par']],
    [RUN, 'd', '5511988887777', 'Nome c1', 'arte.pdf', '2026-12-22T18:02:00.000Z', ['par']],
  ]);
  assert.deepEqual(f.de('confirm').map((p) => p.message_id), ['n-d', 'm-e']);
});

test('dois atendimentos do mesmo cliente são comparados juntos, em um pedido só', async (t) => {
  const muitas = Array.from({ length: 450 }, (_, i) => msg(`m${i}`, `18:0${Math.floor(i / 60) % 10}:${String(i % 60).padStart(2, '0')}`));
  const f = funcao();
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: muitas }, c2: { numero: '55 11 98888-7777', mensagens: [msg('z', '17:00:00')] } });
  assert.equal(soma((await ronda(f.ctx, root)).report).present, 451);
  assert.deepEqual(f.de('check').map((p) => [p.items.length, p.items[0].source_id]), [[451, 'z']]);
});

test('sem --enviar compara e não grava nem avisa', async (t) => {
  const f = funcao({ faltam: ['a'] });
  assert.deepEqual(soma((await ronda({ ...f.ctx, send: false }, copia(t, uma()))).report), { total: 1, present: 0, missing: 1, not_checked: 0, recovered: 0, already: 0, pending: 1 });
  assert.deepEqual(f.pedidos.map((p) => p.action), ['start', 'check']);
});

test('a que já havia entrado conta à parte, e o arquivo dela fica como está', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: [msg('a', '18:00:00'), msg('d', '18:02:00', { mediaType: 'document', body: 'arte.pdf', arquivo: '%PDF 1' })] } });
  const f = funcao({ faltam: ['a', 'd'], responde: { message: (c) => [{ status: c.source_id === 'd' ? 'ja_existe' : 'recuperada', message_id: 'x' }] } });
  const { report } = await ronda(f.ctx, root);
  assert.deepEqual([soma(report).recovered, report.already, report.pending, f.de('prepare').length], [1, 1, 0, 0]);
});

test('--limite e --somente deixam o resto como pendente', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: ['a', 'b', 'c'].map((id, i) => msg(id, `18:0${i}:00`)) } });
  const f = funcao({ faltam: ['a', 'b', 'c'] });
  assert.equal(soma((await ronda(f.ctx, root, { limit: 2 })).report).pending, 1);
  assert.equal(soma((await ronda(f.ctx, root, { only: new Set(['c']) })).report).pending, 2);
  assert.deepEqual(f.de('message').map((m) => m.source_id), ['a', 'b', 'c']);
});

test('foto em dúvida não é gravada: fica pendente e listada, até uma pessoa escolher', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: ['a', 'b'].map((id, i) => msg(id, `18:00:0${i}`, { mediaType: 'image', body: '' })) } });
  const f = funcao({ duvidosas: ['b'] });
  const registro = [];
  const { report } = await ronda(f.ctx, root, { log: async (linha) => { registro.push(linha); } });
  assert.deepEqual([soma(report).missing, report.recovered, report.pending, f.de('message').length], [1, 0, 1, 0]);
  assert.deepEqual(registro, [{ source_id: 'b', mensagem: 'em_duvida' }]);
  assert.equal(soma((await ronda(f.ctx, root, { only: new Set(['b']) })).report).recovered, 1);
});

test('conversa ativa sem arquivo na cópia é problema, e o resto é conferido', async (t) => {
  const { report } = await ronda(funcao().ctx, copia(t, { ...uma(), c2: { numero: '5562977776666', mensagens: [], semArquivo: true } }));
  assert.deepEqual([soma(report).present, report.problem], [1, '1 conversas ativas sem arquivo na cópia']);
});

test('sem número do cliente ou da conexão a mensagem conta como não conferida', async (t) => {
  const f = funcao();
  const { report } = await ronda(f.ctx, copia(t, {
    ...uma(), curto: { numero: '123', mensagens: [msg('x', '18:00:00')] }, semConexao: { numero: '5562977776666', mensagens: [msg('y', '18:00:00'), msg('w', '18:01:00')], conexao: null },
  }));
  assert.deepEqual([soma(report).total, report.not_checked, f.de('check').length], [4, 3, 1]);
});

test('nada conferido nunca é "nada a avisar"', async (t) => {
  for (const conversas of [{ c1: { numero: '5511988887777', mensagens: [] } }, { ...uma(), c1: { numero: '1', mensagens: [msg('a', '18:00:00')] } }]) {
    assert.match((await ronda(funcao().ctx, copia(t, conversas))).report.problem, /nenhuma mensagem foi conferida/);
  }
  const fora = await ronda(funcao({ responde: { check: () => [{ status: 'desligada' }, 503] } }).ctx, copia(t, uma()));
  assert.deepEqual([soma(fora.report).not_checked, fora.report.problem], [1, 'nenhuma mensagem foi conferida']);
});

test('cópia que não terminou, velha, ausente ou de dois números não abre rodada', async (t) => {
  const f = funcao();
  for (const registro of [null, RODADA.replace('anexos rc=0', 'anexos rc=1'), RODADA.replace(/== .* fim\n/, ''), `${RODADA}== 2026-12-23 09:00:00 texto\ntexto rc=0\n`]) {
    const fim = await ronda(f.ctx, copia(t, uma(), registro));
    assert.match(fim.report.problem, /não está em dia/);
    assert.equal(fim.runId, null);
  }
  const dois = copia(t, { ...uma(), c2: { numero: '5562977776666', mensagens: [msg('b', '18:00:00')], conexao: '556230000000' } });
  assert.match((await ronda(f.ctx, dois)).report.problem, /2 números/);
  assert.equal(f.pedidos.length, 0);
  const root = copia(t, uma());
  assert.equal(copyIsFresh(root, AGORA), true);
  assert.equal(copyIsFresh(root, AGORA + 86_400_000), false);
  appendFileSync(path.join(root, 'rodada-20261223.log'), RODADA);
  assert.equal(copyIsFresh(root, Date.now()), true);
});

test('gravação que falha para na terceira e vira problema', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: ['a', 'b', 'c', 'd'].map((id, i) => msg(id, `18:0${i}:00`)) } });
  const f = funcao({ faltam: ['a', 'b', 'c', 'd'], responde: { message: () => [{ error: 'x' }, 500] } });
  const { report } = await ronda(f.ctx, root);
  assert.deepEqual([soma(report).missing, report.pending, report.problem, f.de('message').length], [4, 4, 'a gravação parou por http_500', 3]);
  const recusa = await ronda(funcao({ responde: { start: () => [{ status: 'recusada' }, 409] } }).ctx, root);
  assert.deepEqual([recusa.runId, recusa.report.problem], [null, 'a rodada não abriu: recusada']);
});

test('arquivo que não foi ligado aparece no aviso', async (t) => {
  const root = copia(t, { c1: { numero: '5511988887777', mensagens: [msg('d', '18:02:00', { mediaType: 'document', body: 'arte.pdf', arquivo: '%PDF 1' })] } });
  const fim = await ronda(funcao({ faltam: ['d'], responde: { prepare: () => [{ status: 'recusado' }, 409] } }).ctx, root);
  assert.deepEqual([soma(fim.report).recovered, fim.report.problem, fim.files.falharam], [1, '1 arquivos não foram ligados', 1]);
});

test('só conta como avisado quando o aviso foi gravado', async () => {
  const report = { total: 1, present: 0, missing: 1, not_checked: 0, recovered: 1, already: 0, pending: 0 };
  const boa = funcao();
  assert.equal(await announce(boa.ctx, { runId: RUN, report }), true);
  assert.deepEqual(boa.pedidos[0], { action: 'finish', run_id: RUN, ...report });
  assert.equal(await announce(boa.ctx, { runId: null, report: { ...report, problem: 'a cópia não está em dia' } }), true);
  assert.deepEqual(boa.pedidos[1], { action: 'alert', problem: 'a cópia não está em dia' });
  assert.equal(await announce(funcao({ responde: { finish: () => [{ status: 'ninguem_avisado' }, 500] } }).ctx, { runId: RUN, report }), false);
});

test('o que não tem conteúdo entra com a hora e o motivo', () => {
  const texto = (resto) => describeMessage(msg('x', '18:47:46', resto)).content;
  assert.equal(texto({ isDeleted: true }), '[Mensagem apagada pelo cliente, 22/12 às 15:47:46]');
  assert.equal(texto({ mediaType: 'missed', body: null }), '[Mensagem que o WhatsApp não entregou, 22/12 às 15:47:46]');
  assert.equal(texto({ body: ' ' }), '[Mensagem recebida sem texto, veja no celular, 22/12 às 15:47:46]');
  assert.equal(texto({ mediaType: 'product', body: 'Caneca' }), '[produto do catálogo]\nCaneca');
  assert.deepEqual(describeMessage(msg('x', '18:00:00', { mediaType: 'ptt', body: '' })), { type: 'audio', content: '[Áudio]', file: true });
});
