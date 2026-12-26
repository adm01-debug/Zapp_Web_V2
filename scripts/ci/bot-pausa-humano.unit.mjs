// Guard da migration IA-108c (bot pausa quando o atendente responde): trava o gatilho
// em messages, o filtro de quem conta como humano e a garantia de nunca barrar o INSERT.
// O comportamento em banco é provado por scripts/db-audit/bot-pausa-humano.test.sh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const RAIZ = new URL('../../', import.meta.url);
const sql = await readFile(
  new URL('supabase/migrations/20261209181000_bot_pausa_quando_humano_responde.sql', RAIZ),
  'utf8',
);
// Sem comentários: os asserts olham o SQL executável, não a prosa do cabeçalho.
const codigo = sql.replace(/--[^\n]*/gu, '');

const gatilho = codigo.match(/CREATE TRIGGER trg_messages_pausa_bot_humano[\s\S]*?;/u)?.[0] ?? '';
const funcao = codigo.match(
  /CREATE OR REPLACE FUNCTION public\.messages_pausa_bot_quando_humano_responde\(\)[\s\S]*?\n\$\$;/u,
)?.[0] ?? '';

test('gatilho AFTER INSERT em public.messages, por linha', () => {
  assert.ok(gatilho, 'CREATE TRIGGER trg_messages_pausa_bot_humano ausente');
  assert.match(gatilho, /AFTER INSERT ON public\.messages/u);
  assert.match(gatilho, /FOR EACH ROW/u);
  assert.match(gatilho, /EXECUTE FUNCTION public\.messages_pausa_bot_quando_humano_responde\(\)/u);
});

test('filtro WHEN: sender agent, agent_id e contact_id preenchidos', () => {
  const when = gatilho.match(/WHEN \(([\s\S]*?)\)\s*EXECUTE/u)?.[1] ?? '';
  assert.match(when, /NEW\.sender = 'agent'/u);
  assert.match(when, /NEW\.agent_id IS NOT NULL/u);
  assert.match(when, /NEW\.contact_id IS NOT NULL/u);
});

test('reaproveita hold_conversation com a janela de 30 min das portas de assunção', () => {
  assert.ok(funcao, 'função do gatilho ausente');
  assert.match(funcao, /PERFORM public\.hold_conversation\(NEW\.contact_id, 30\)/u);
  assert.doesNotMatch(codigo, /INSERT INTO public\.conversation_ownership/iu, 'a regra de posse não pode ser duplicada');
});

test('só age com usuário real: auth.uid() e agent_id do próprio usuário', () => {
  assert.match(funcao, /v_uid uuid := auth\.uid\(\)/u);
  assert.match(funcao, /IF v_uid IS NULL THEN\s+RETURN NEW;/u);
  assert.match(funcao, /NEW\.agent_id IS DISTINCT FROM public\.get_profile_id_for_user\(v_uid\)/u);
});

test('nunca barra a gravação: erro vira WARNING e devolve NEW', () => {
  assert.match(funcao, /EXCEPTION WHEN OTHERS THEN\s+RAISE WARNING[\s\S]*RETURN NEW;/u);
  assert.doesNotMatch(funcao, /RAISE EXCEPTION/u);
});

test('SECURITY DEFINER com search_path fixo e sem EXECUTE para anon/authenticated', () => {
  assert.match(funcao, /SECURITY DEFINER\s+SET search_path = public, pg_temp/u);
  assert.match(codigo, /REVOKE ALL ON FUNCTION public\.messages_pausa_bot_quando_humano_responde\(\) FROM PUBLIC, anon, authenticated;/u);
  assert.doesNotMatch(codigo, /GRANT EXECUTE ON FUNCTION public\.messages_pausa_bot_quando_humano_responde/iu);
});

test('o contrato em Postgres descartável existe', async () => {
  const teste = await readFile(new URL('scripts/db-audit/bot-pausa-humano.test.sh', RAIZ), 'utf8');
  assert.match(teste, /20261209181000_bot_pausa_quando_humano_responde\.sql/u);
});
