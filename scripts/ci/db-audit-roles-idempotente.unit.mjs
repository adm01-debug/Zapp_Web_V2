// Guarda: contrato de `scripts/db-audit/` nao pode criar role de fixture sem
// protecao. O `docker-shim` da um banco isolado por invocacao, mas **role e
// global do cluster** e o cluster do job `offline-contract` e compartilhado
// pelos ~48 contratos. Um `CREATE ROLE anon NOLOGIN;` cru aborta com
// `role "anon" already exists` assim que outro contrato roda antes — foi o que
// deixou o check "Contrato DB offline" vermelho.
//
// Protecao aceita (qualquer uma):
//   - `IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ...)`
//   - `EXCEPTION WHEN duplicate_object THEN NULL`
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'scripts/db-audit';

// Ocorrencias que NAO criam role de verdade. Cada entrada precisa de motivo.
const EXCECOES = new Map([
  [
    'supabase-snapshot-stats.test.sh',
    'o texto aparece como string literal da tabela de casos que testa a redacao de senha, nao como DDL executado',
  ],
]);

function contratos() {
  return readdirSync(DIR)
    .filter((n) => /\.test\.(sh|mjs)$/.test(n))
    .sort();
}

function temProtecao(texto) {
  return /pg_roles/.test(texto) || /duplicate_object/.test(texto);
}

test('todo contrato de db-audit cria role de fixture de forma idempotente', () => {
  const faltando = [];
  for (const nome of contratos()) {
    const texto = readFileSync(join(DIR, nome), 'utf8');
    const linhas = texto
      .split('\n')
      .map((l, i) => [i + 1, l])
      .filter(([, l]) => /CREATE ROLE/i.test(l) && !/duplicate_object/i.test(l));
    if (linhas.length === 0) continue;
    if (EXCECOES.has(nome)) continue;
    if (temProtecao(texto)) continue;
    faltando.push(`${nome}:${linhas.map(([n]) => n).join(',')}`);
  }
  assert.deepEqual(
    faltando,
    [],
    `contratos criam role sem guarda (o cluster do CI e compartilhado): ${faltando.join(' | ')}`,
  );
});

test('cada excecao declarada ainda existe e continua sem DDL de role executado', () => {
  for (const [nome, motivo] of EXCECOES) {
    const texto = readFileSync(join(DIR, nome), 'utf8');
    assert.ok(/CREATE ROLE/i.test(texto), `${nome}: excecao obsoleta, nao ha mais CREATE ROLE`);
    assert.ok(motivo.length > 20, `${nome}: motivo da excecao precisa ser explicito`);
  }
});

test('o docker-shim nao usa DROP ROLE com CASCADE', () => {
  // `DROP ROLE` nao aceita CASCADE na gramatica do PostgreSQL: a sentenca
  // sempre erra com `syntax error at or near "CASCADE"` e a liberacao vira
  // no-op silenciosa (o `2>&1` engole e o `|| continue` pula o marcador).
  const shim = readFileSync(join(DIR, 'docker-shim'), 'utf8');
  const ruins = shim
    .split('\n')
    .map((l, i) => [i + 1, l])
    .filter(([, l]) => /DROP ROLE[^;]*CASCADE/i.test(l) && !/^\s*#/.test(l));
  assert.deepEqual(
    ruins.map(([n]) => n),
    [],
    'DROP ROLE ... CASCADE e erro de sintaxe: a role nao cai',
  );
});
