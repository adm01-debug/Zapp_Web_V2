#!/usr/bin/env node
// Guarda do legado F32 do Multiplix: as 6 funções `*_multiplix_recipient*` estão DEPRECATED
// (ver docs/agentes/funcoes-orfas-superadas.md). Código vivo só pode usar as versões `*_item`.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const RAIZ = new URL('../../', import.meta.url).pathname;
const LEGADO = [
  'claim_multiplix_recipient',
  'complete_multiplix_recipient',
  'mark_multiplix_recipient_dispatch_started',
  'persist_multiplix_recipient_message_snapshot',
  'record_multiplix_recipient_sent',
  'release_multiplix_recipient_claim',
];
const ITEM = [
  'claim_multiplix_item',
  'complete_multiplix_item',
  'mark_multiplix_item_dispatch_started',
  'persist_multiplix_item_message_snapshot',
  'record_multiplix_item_sent',
  'release_multiplix_item_claim',
];
const PASTAS = ['src', 'supabase/functions', 'api', 'server'];
// types.ts é gerado e cita todo objeto do banco.
const IGNORA = new Set(['src/integrations/supabase/types.ts']);

function* arquivos(dir) {
  let nomes;
  try { nomes = readdirSync(dir); } catch { return; }
  for (const nome of nomes) {
    if (nome === 'node_modules') continue;
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) yield* arquivos(p);
    else if (/\.(ts|tsx|js|mjs)$/.test(nome)) yield p;
  }
}

export function achaLegado(conteudoPorArquivo, nomes = LEGADO) {
  const achados = [];
  for (const [arq, txt] of conteudoPorArquivo) {
    for (const n of nomes) if (new RegExp(`\\b${n}\\b`).test(txt)) achados.push(`${arq}: ${n}`);
  }
  return achados;
}

test('código vivo não usa as funções legadas por destinatário (F32)', () => {
  const lidos = [];
  for (const pasta of PASTAS) {
    for (const f of arquivos(join(RAIZ, pasta))) {
      const rel = relative(RAIZ, f);
      if (!IGNORA.has(rel)) lidos.push([rel, readFileSync(f, 'utf8')]);
    }
  }
  assert.deepEqual(achaLegado(lidos), []);
});

test('o worker multiplix-send continua usando as 6 funções *_item', () => {
  const txt = readFileSync(join(RAIZ, 'supabase/functions/multiplix-send/index.ts'), 'utf8');
  for (const n of ITEM) assert.match(txt, new RegExp(`\\b${n}\\b`), `worker deixou de chamar ${n}`);
});

test('a guarda acusa uso do legado (fixture negativa)', () => {
  const r = achaLegado([['x.ts', "supabase.rpc('claim_multiplix_recipient', {})"]]);
  assert.deepEqual(r, ['x.ts: claim_multiplix_recipient']);
  assert.deepEqual(achaLegado([['y.ts', "rpc('claim_multiplix_item')"]]), []);
});
