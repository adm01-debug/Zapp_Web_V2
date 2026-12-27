// Script que devolve ao Zapp os arquivos da cópia: confere antes de enviar, nunca sai da pasta da
// cópia, para quando algo está errado e pode rodar de novo.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runPlan } from '../midia/importar-do-arquivo.mjs';

const URL_BASE = 'https://projeto.supabase.co';
const SEGREDO = 'segredo-de-teste';

async function cenario(t, quantos = 1, responde = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'copia-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const itens = [];
  for (let i = 0; i < quantos; i += 1) {
    const dados = Buffer.from(`%PDF-1.7 arquivo ${i}`);
    await writeFile(path.join(root, `${i}.pdf`), dados);
    itens.push({
      message_id: `m${i}`, source: 'whaticket', source_id: `w${i}`, arquivo: `${i}.pdf`, bytes: dados.length,
      sha256: createHash('sha256').update(dados).digest('hex'), file_name: `${i}.pdf`, mimetype: 'application/pdf',
    });
  }
  const chamadas = [];
  const guardados = new Set();
  const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status });
  const fetchFalso = async (url, opcoes) => {
    if (opcoes.method === 'PUT') {
      const partes = [];
      for await (const parte of opcoes.body) partes.push(parte);
      chamadas.push(['PUT', url, Buffer.concat(partes).toString(), opcoes.headers['content-type']]);
      return new Response('{}', { status: responde.envio ?? 200 });
    }
    const corpo = JSON.parse(opcoes.body);
    const { action, message_id: id } = corpo;
    const esperada = createHmac('sha256', SEGREDO).update(`${opcoes.headers['x-timestamp']}.${opcoes.body}`).digest('hex');
    if (opcoes.headers['x-webhook-signature'] !== `sha256=${esperada}`) return json({ status: 'negado' }, 401);
    chamadas.push(action === 'message' ? [action, corpo] : [action, id]);
    if (responde[action]) return json(...responde[action]);
    if (action === 'message') return json({ status: 'recuperada', message_id: `novo-${corpo.source_id}` });
    if (guardados.has(id)) return json({ status: 'ja_guardado' });
    if (action === 'prepare') return json({ status: 'enviar', upload_url: `${URL_BASE}/storage/v1/object/upload/sign/${id}?token=t`, content_type: 'application/pdf' });
    guardados.add(id);
    return json({ status: 'recuperado' });
  };
  return { root, itens, chamadas, ctx: { url: URL_BASE, secret: SEGREDO, root, send: true, fetch: fetchFalso } };
}

test('sem --enviar só confere a cópia: nenhuma chamada sai', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t, 2);
  const fim = await runPlan({ ...ctx, send: false }, itens);
  assert.deepEqual([fim, chamadas.length], [{ totals: { conferido: 2 }, stopped: null }, 0]);
});

test('prepara, envia o arquivo inteiro e confirma', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t);
  const registro = [];
  const fim = await runPlan(ctx, itens, { log: async (linha) => { registro.push(linha.status); } });
  assert.deepEqual(fim, { totals: { recuperado: 1 }, stopped: null });
  assert.deepEqual(chamadas.map((c) => c[0]), ['prepare', 'PUT', 'confirm']);
  assert.deepEqual(chamadas[1].slice(2), ['%PDF-1.7 arquivo 0', 'application/pdf']);
  assert.deepEqual(registro, ['recuperado']);
});

test('respeita o lote, e o que já voltou não gasta a cota nem é enviado de novo', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t, 7);
  assert.deepEqual((await runPlan(ctx, itens, { limit: 5 })).totals, { recuperado: 5 });
  assert.deepEqual((await runPlan(ctx, itens, { limit: 5 })).totals, { ja_guardado: 5, recuperado: 2 });
  assert.equal(chamadas.filter((c) => c[0] === 'PUT').length, 7);
});

test('arquivo alterado, ausente ou fora da pasta da cópia não é enviado', async (t) => {
  const { ctx, itens, chamadas, root } = await cenario(t, 1);
  await writeFile(path.join(root, 'trocado.pdf'), Buffer.from('%PDF-1.7 arquivo X'));
  const fora = await cenario(t, 1);
  await symlink(path.join(fora.root, '0.pdf'), path.join(root, 'atalho.pdf'));
  const casos = [
    ['trocado.pdf', 'copia_com_outra_assinatura'], ['nao-existe.pdf', 'arquivo_ausente_na_copia'],
    [path.relative(root, path.join(fora.root, '0.pdf')), 'fora_da_copia'], ['atalho.pdf', 'fora_da_copia'],
  ];
  for (const [arquivo, esperado] of casos) {
    assert.deepEqual((await runPlan(ctx, [{ ...itens[0], arquivo }])).totals, { [esperado]: 1 }, arquivo);
  }
  assert.equal(chamadas.length, 0);
});

test('para na recusa de acesso e na terceira falha seguida', async (t) => {
  const desligada = await cenario(t, 5, { prepare: [{ status: 'desligada' }, 503] });
  assert.deepEqual(await runPlan(desligada.ctx, desligada.itens), { totals: { desligada: 1 }, stopped: 'desligada' });
  const recusa = await cenario(t, 5, { envio: 413 });
  assert.deepEqual(await runPlan(recusa.ctx, recusa.itens), { totals: { envio_recusado_413: 3 }, stopped: 'tres_falhas_seguidas' });
  assert.equal(recusa.chamadas.some((c) => c[0] === 'confirm'), false);
});

test('não envia para endereço fora do projeto', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t, 1, { prepare: [{ status: 'enviar', upload_url: 'https://outro.exemplo/x', content_type: 'application/pdf' }] });
  assert.deepEqual((await runPlan(ctx, itens)).totals, { endereco_de_envio_estranho: 1 });
  assert.equal(chamadas.some((c) => c[0] === 'PUT'), false);
});

test('mensagem que o Zapp nunca recebeu entra primeiro e o arquivo é ligado a ela', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t);
  const { message_id: _sem, ...comArquivo } = itens[0];
  const mensagem = { connection_id: 'c', phone: '5511988887777', content: '0.pdf', message_type: 'document', created_at: '2026-12-22T18:30:00Z' };
  const fim = await runPlan(ctx, [{ ...comArquivo, mensagem }, { source: 'whaticket', source_id: 'w9', mensagem: { ...mensagem, message_type: 'text', content: 'oi' } }]);
  assert.deepEqual(fim, { totals: { recuperada: 2 }, stopped: null });
  assert.deepEqual(chamadas.map((c) => (c[0] === 'message' ? c[0] : `${c[0]} ${c[0] === 'PUT' ? '' : c[1]}`.trim())),
    ['message', 'prepare novo-w0', 'PUT', 'confirm novo-w0', 'message']);
  assert.deepEqual(chamadas[0][1], { action: 'message', source: 'whaticket', source_id: 'w0', ...mensagem });
});

test('sem --enviar a mensagem também não sai, e arquivo que falha fica registrado', async (t) => {
  const { ctx, itens, chamadas } = await cenario(t, 1, { envio: 413 });
  const item = { ...itens[0], message_id: undefined, mensagem: { content: 'x' } };
  assert.deepEqual((await runPlan({ ...ctx, send: false }, [item])).totals, { conferido: 1 });
  assert.equal(chamadas.length, 0);
  assert.deepEqual((await runPlan(ctx, [item])).totals, { 'mensagem_entrou_sem_arquivo:envio_recusado_413': 1 });
  // Arquivo que não serve não segura a mensagem.
  chamadas.length = 0;
  assert.deepEqual((await runPlan(ctx, [{ ...item, bytes: 1 }])).totals, { 'mensagem_entrou_sem_arquivo:copia_com_outro_tamanho': 1 });
  assert.deepEqual(chamadas.map((c) => c[0]), ['message']);
});
