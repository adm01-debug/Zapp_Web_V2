/**
 * Contrato de `talkx_audience_query` — o filtro de consentimento revogado não pode
 * sumir de novo.
 *
 * A migration 20261206210000_x126_filtros_funil_rfm.sql redefiniu a função a partir
 * de uma versão anterior ao X032/N10 e apagou duas cláusulas: a exclusão mandatória
 * de `consent_status = 'revoked'` e o modo estrito opcional lido de
 * `talkx_settings.require_granted_consent`. O resultado medido em produção foi a RPC
 * de audiência de campanhas deixar de bloquear quem revogou consentimento — risco
 * LGPD ativo. A migration 20261219240000_x126_restaura_filtro_consent_revogado.sql
 * reaplica as duas cláusulas por cima do corpo vigente.
 *
 * Este teste é estático de propósito: olha a ÚLTIMA definição da função por ordem de
 * nome de arquivo (a que o replay de migrations executa por último) e exige as duas
 * cláusulas. É o que impede uma migration futura de reintroduzir a regressão em
 * silêncio.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations');
const MARCA = 'create or replace function public.talkx_audience_query(';

const definicoes = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => ({ arquivo: f, sql: readFileSync(join(MIGRATIONS_DIR, f), 'utf8') }))
  .filter(({ sql }) => sql.toLowerCase().includes(MARCA));

test('a última definição de talkx_audience_query corta consentimento revogado', () => {
  assert.ok(definicoes.length > 0, 'nenhuma migration define talkx_audience_query');
  const ultima = definicoes[definicoes.length - 1];
  const corpo = ultima.sql.toLowerCase();

  assert.match(
    corpo, /consent_status\s*=\s*'revoked'/,
    `${ultima.arquivo}: talkx_audience_query voltou a aceitar quem revogou o consentimento`,
  );
});

test('a última definição respeita o modo estrito de talkx_settings', () => {
  const ultima = definicoes[definicoes.length - 1];
  assert.match(
    ultima.sql.toLowerCase(), /require_granted_consent/,
    `${ultima.arquivo}: modo estrito de consentimento (require_granted_consent) desapareceu`,
  );
});

test('a função continua autenticada e SECURITY DEFINER com search_path fixo', () => {
  const ultima = definicoes[definicoes.length - 1];
  const corpo = ultima.sql.toLowerCase();
  assert.match(corpo, /security definer/);
  assert.match(corpo, /set search_path/);
  assert.match(corpo, /talkx_audience_authentication_required/);
});
