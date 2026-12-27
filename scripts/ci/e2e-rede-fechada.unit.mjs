// Spec com sessão falsa não pode falar com a Supabase de produção. A trava mora em
// e2e/fixtures/rede-fechada.ts e entra por `installFakeSession`; aqui, sem navegador, reprova
// quem monta uma sessão à mão no localStorage sem passar por ela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..', '..');
const E2E = join(RAIZ, 'e2e');

/** Grava a sessão do supabase-js no localStorage: pela chave escrita à mão ou por variável, com token no valor. */
const GRAVA_SESSAO = /localStorage\.setItem\(\s*['"`]sb-|localStorage\.setItem\([^;]*(?:session|sessao|access_token)/i;
const CITA_SESSAO = /auth-token|SUPABASE_STORAGE_KEY|AUTH_STORAGE_KEY/;
const PASSA_PELA_TRAVA = /\b(?:installFakeSession|fecharRedeReal|mockTalkXVisual|mockEmailNavy)\s*\(/;

export function violacoes(arquivos) {
  return arquivos
    .filter(({ texto }) => CITA_SESSAO.test(texto) && GRAVA_SESSAO.test(texto) && !PASSA_PELA_TRAVA.test(texto))
    .map(({ nome }) => nome);
}

const arquivosE2E = () => readdirSync(E2E, { recursive: true, encoding: 'utf8' })
  .filter((nome) => /\.(ts|mjs|js)$/.test(nome) && !nome.includes('.auth'))
  .map((nome) => ({ nome, texto: readFileSync(join(E2E, nome), 'utf8') }));

test('installFakeSession fecha a rede antes de qualquer outra coisa', () => {
  const texto = readFileSync(join(E2E, 'fixtures', 'talkx-demo.ts'), 'utf8');
  const corpo = texto.slice(texto.indexOf('export async function installFakeSession'));
  const trava = corpo.indexOf('await fecharRedeReal(page.context())');
  assert.ok(trava > 0 && trava < corpo.indexOf('addInitScript'), 'installFakeSession deixou de chamar fecharRedeReal');
});

test('nenhuma spec monta sessão falsa por fora da trava', () => {
  assert.deepEqual(violacoes(arquivosE2E()), []);
});

test('o detector enxerga a sessão montada à mão e aceita quem usa a trava', () => {
  const aMao = "const k = 'sb-abc-auth-token'; await page.addInitScript(() => localStorage.setItem('sb-abc-auth-token', '{}'));";
  assert.deepEqual(violacoes([{ nome: 'nova.spec.ts', texto: aMao }]), ['nova.spec.ts']);
  assert.deepEqual(violacoes([{ nome: 'nova.spec.ts', texto: `await installFakeSession(page);\n${aMao}` }]), []);
  assert.deepEqual(violacoes([{ nome: 'le.spec.ts', texto: "localStorage.getItem('sb-abc-auth-token')" }]), []);
});

test('websocket, REST, auth, storage e funções entram na trava', () => {
  const texto = readFileSync(join(E2E, 'fixtures', 'rede-fechada.ts'), 'utf8');
  assert.match(texto, /context\.route\(\(url\) => url\.origin === SUPABASE_URL \|\| url\.hostname\.endsWith\('\.supabase\.co'\)/);
  assert.match(texto, /await simularTempoReal\(context\)/);
  assert.match(texto, /expect\.soft\(pedido/);
});
