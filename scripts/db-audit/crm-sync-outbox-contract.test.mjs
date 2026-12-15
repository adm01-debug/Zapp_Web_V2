import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const foundation = await readFile(
  new URL('../../supabase/migrations/20260908180000_crm_contact_links_and_sync_outbox.sql', import.meta.url),
  'utf8',
);
const hardening = await readFile(
  new URL('../../supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql', import.meta.url),
  'utf8',
);
const rollout = await readFile(
  new URL('../../supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql', import.meta.url),
  'utf8',
);
const motor = await readFile(
  new URL('../../supabase/migrations/20261204170000_crm_sync_health_motor.sql', import.meta.url),
  'utf8',
);
const migration = `${foundation}\n${hardening}\n${rollout}`;

test('outbox is idempotent per closure and uses stable external identity links', () => {
  assert.match(migration, /idempotency_key text NOT NULL UNIQUE/i);
  assert.match(migration, /UNIQUE \(closure_id\)/i);
  assert.match(migration, /UNIQUE \(zapp_contact_id\)/i);
  assert.match(migration, /external_contact_id text NOT NULL/i);
});

test('claim is concurrent-safe and recovers stale locks', () => {
  assert.match(migration, /FOR UPDATE SKIP LOCKED/i);
  assert.match(migration, /status = 'processing' AND locked_at < now\(\) - interval '5 minutes'/i);
  assert.match(migration, /locked_at < now\(\) - interval '5 minutes'/i);
  assert.match(migration, /attempt_count < max_attempts/i);
  assert.match(hardening, /lease_token = gen_random_uuid\(\)/i);
  assert.doesNotMatch(hardening, /attempt_count < (?:q\.)?max_attempts OR (?:q\.)?status = 'processing'/i);
  assert.match(hardening, /LEASE_EXPIRED_MAX_ATTEMPTS/i);
});

test('failures back off and eventually enter dead letter', () => {
  assert.match(migration, /THEN 'dead_letter' ELSE 'failed'/i);
  assert.match(migration, /power\(2,/i);
  assert.match(migration, /LEAST\(3600,/i);
});

test('completion and failure reject lost state transitions', () => {
  assert.equal((hardening.match(/GET DIAGNOSTICS v_rows = ROW_COUNT/gi) || []).length, 2);
  assert.equal((hardening.match(/lease_token = p_lease_token/gi) || []).length, 2);
  assert.equal((hardening.match(/RAISE EXCEPTION 'crm_sync_outbox_lease_lost'/gi) || []).length, 2);
});

test('queue mutation RPCs are service-role only', () => {
  for (const name of ['claim_crm_sync_outbox', 'claim_crm_sync_outbox_by_id', 'complete_crm_sync_outbox', 'fail_crm_sync_outbox']) {
    assert.match(migration, new RegExp(`REVOKE ALL ON FUNCTION public\\.${name}`));
    assert.match(migration, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}[^;]+ TO service_role`, 's'));
  }
  assert.match(migration, /ALTER TABLE public\.crm_sync_outbox ENABLE ROW LEVEL SECURITY/i);
});

test('health metrics are aggregate-only and admin/service protected', () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.get_crm_sync_health\(\)/i);
  assert.match(migration, /auth\.role\(\) <> 'service_role'/i);
  assert.match(migration, /public\.is_admin_or_supervisor\(auth\.uid\(\)\)/i);
  assert.match(migration, /'dead_letter'/i);
  assert.match(migration, /'oldest_ready_age_seconds'/i);
  assert.match(migration, /'succeeded_without_link'/i);
  assert.match(hardening, /FUNCTION public\.get_crm_sync_health\(\)\s*RETURNS jsonb/i);
});

test('closure trigger stores no full message transcript', () => {
  assert.match(migration, /AFTER INSERT ON public\.conversation_closures/i);
  assert.doesNotMatch(migration, /FROM public\.messages/i);
});

test('hardening preserves audit rows and fails closed on missing claims', () => {
  assert.match(hardening, /ON DELETE SET NULL/i);
  assert.match(hardening, /COALESCE\(auth\.role\(\), ''\) <> 'service_role'/i);
  assert.match(hardening, /COALESCE\(public\.is_admin_or_supervisor\(auth\.uid\(\)\), false\) IS NOT TRUE/i);
  assert.match(hardening, /status = 'dead_letter'.+last_error_code/s);
  assert.match(hardening, /octet_length\(payload::text\) <= 20000/i);
});

test('legacy rows are remediated before every outbox constraint is validated', () => {
  for (const constraint of [
    'crm_sync_outbox_payload_size', 'crm_sync_outbox_external_ids_bounded',
    'crm_sync_outbox_lease_state', 'crm_sync_outbox_success_state',
    'crm_sync_outbox_phone_state',
  ]) {
    assert.match(rollout, new RegExp(`VALIDATE CONSTRAINT ${constraint}`, 'i'));
  }
  assert.match(rollout, /LEGACY_PAYLOAD_OVERSIZE/i);
  assert.match(rollout, /original_sha256/i);
});

test('CRM links follow least privilege and contact merge is atomic', () => {
  assert.match(rollout, /REVOKE ALL ON TABLE public\.crm_contact_links FROM anon, authenticated/i);
  assert.match(rollout, /GRANT SELECT ON TABLE public\.crm_contact_links TO authenticated/i);
  assert.doesNotMatch(rollout, /GRANT (?:INSERT|UPDATE|DELETE|TRUNCATE)[^;]+crm_contact_links[^;]+authenticated/i);
  assert.match(rollout, /FUNCTION public\.merge_contacts_atomic/i);
  assert.match(rollout, /FOR UPDATE/i);
  assert.match(rollout, /crm_contact_link_conflict/i);
  assert.match(rollout, /REVOKE ALL ON FUNCTION public\.merge_contacts_atomic[^;]+FROM PUBLIC, anon/i);
  assert.match(rollout, /FUNCTION public\.upsert_crm_contact_link_guarded/i);
  assert.match(rollout, /ON CONFLICT \(zapp_contact_id\) DO UPDATE[\s\S]*external_contact_id = EXCLUDED\.external_contact_id/i);
  assert.match(rollout, /GET DIAGNOSTICS v_rows = ROW_COUNT;[\s\S]*v_rows <> 1[\s\S]*crm_contact_link_conflict/i);
  assert.match(rollout, /FUNCTION public\.redact_crm_sync_on_contact_delete/i);
  assert.match(rollout, /last_error_code = 'CONTACT_DELETED'/i);
});

/**
 * CRM-MOTOR (20261204170000). A fila de producao tem 474 itens em `pending` com
 * attempt_count = 0: o cron `crm-sync-outbox` roda a cada 2 min, grava `succeeded` e sai no
 * primeiro IF porque `crm_sync_outbox_cron_enabled()` e false — flag `crm.integration` ligada
 * e os dois segredos do cofre ausentes. A RPC de saude passa a devolver esse estado para a
 * tela poder dizer a CAUSA. O risco a travar aqui e vazamento de credencial: a funcao pode
 * olhar o NOME do segredo, nunca o valor.
 */
test('motor da saude do CRM expoe a causa sem tocar em valor de segredo', () => {
  assert.match(motor, /CREATE OR REPLACE FUNCTION public\.get_crm_sync_health\(\)/i);
  assert.match(motor, /'motor', v_motor/);
  assert.match(motor, /'never_attempted'/);
  assert.match(motor, /'can_drain', COALESCE\(public\.crm_sync_outbox_cron_enabled\(\), false\)/i);
  assert.match(motor, /flag\.key = 'crm\.integration'/i);

  // Presenca do segredo, nunca o conteudo: EXISTS sobre vault.secrets.name.
  assert.match(motor, /EXISTS \(\s*SELECT 1 FROM vault\.secrets AS secret WHERE secret\.name = 'crm_sync_outbox_url'/is);
  assert.match(motor, /EXISTS \(\s*SELECT 1 FROM vault\.secrets AS secret WHERE secret\.name = 'crm_sync_outbox_cron_secret'/is);
  assert.doesNotMatch(motor, /decrypted_secret/i);
  assert.doesNotMatch(motor, /vault\.decrypted_secrets/i);

  // Leitura do historico do cron limitada a 1 dia (usa o indice de start_time).
  assert.equal((motor.match(/run\.start_time >= now\(\) - interval '1 day'/g) || []).length, 2);

  // Guarda e contrato da funcao preservados.
  assert.match(motor, /COALESCE\(auth\.role\(\), ''\) <> 'service_role'/);
  assert.match(motor, /COALESCE\(public\.is_admin_or_supervisor\(auth\.uid\(\)\), false\) IS NOT TRUE/);
  assert.match(motor, /RETURNS jsonb\s*LANGUAGE plpgsql\s*STABLE\s*SECURITY DEFINER\s*SET search_path = public, pg_temp/i);

  // Contadores que a tela ja usava continuam no retorno.
  for (const chave of ['pending', 'processing', 'failed', 'dead_letter', 'succeeded_24h', 'succeeded_without_link', 'oldest_ready_age_seconds', 'generated_at']) {
    assert.match(motor, new RegExp(`'${chave}'`), `chave ${chave} saiu do retorno`);
  }

  // Nenhum GRANT/REVOKE: a ACL e a da 20260908220000.
  assert.doesNotMatch(motor, /^\s*(GRANT|REVOKE)\b/im);
});
