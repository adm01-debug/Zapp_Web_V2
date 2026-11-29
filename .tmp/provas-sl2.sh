#!/usr/bin/env bash
# Provas SL2 (auth): type-check dos handlers tocados + testes das funcoes.
cd "$(dirname "$0")/.." || exit 1
echo "== deno check (handlers tocados + _shared/validation) =="
deno check --config scripts/ci/deno.json --frozen \
  supabase/functions/auth-login/index.ts \
  supabase/functions/approve-password-reset/index.ts \
  supabase/functions/_shared/validation.ts 2>&1 | tail -5
echo "deno_check_rc=${PIPESTATUS[0]}"
echo
echo "== deno test (provas da fatia) =="
deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 \
  supabase/functions/auth-login/index.test.ts \
  supabase/functions/approve-password-reset/index.test.ts \
  supabase/functions/_shared/validation.degraded.test.ts \
  supabase/functions/_shared/validation.logger.test.ts \
  supabase/functions/_shared/__tests__/gmail-helpers.test.ts \
  supabase/functions/_shared/__tests__/gmail-helpers-account-scope.test.ts 2>&1 | tail -25
echo "deno_test_rc=${PIPESTATUS[0]}"
