-- E004 ? tokens do Gmail fora do alcance do usuario comum
--
-- Problema: `gmail_accounts` guarda os tokens cifrados da conta Gmail
-- (`access_token_encrypted`, `refresh_token_encrypted`) e o papel
-- `authenticated` continua com SELECT na tabela inteira. A policy
-- "Block authenticated gmail reads" (`20260404175012`) fecha a linha, mas
-- qualquer GRANT de coluna ou policy nova reabre o token; e o RLS nao protege
-- a listagem de colunas.
--
-- Correcao: tirar o SELECT da tabela de `anon`/`authenticated` e devolver
-- somente as colunas nao sensiveis. INSERT/UPDATE/DELETE ficam como estao (o
-- front nunca escreve nessas colunas) e `service_role` continua lendo tudo,
-- que e como as edge functions Gmail obtem os tokens
-- (`get_gmail_tokens`/`store_gmail_tokens`, SECURITY DEFINER).
--
-- O front le por `get_own_gmail_accounts()` (RPC, SECURITY DEFINER) e pela
-- view `gmail_accounts_safe`; nao ha `from('gmail_accounts')` em `src/`.
--
-- Rollback:
--   REVOKE SELECT (
--     id, user_id, email_address, is_active, sync_status, last_sync_at,
--     last_error, token_expires_at, created_at, updated_at
--   ) ON public.gmail_accounts FROM anon, authenticated;
--   GRANT SELECT ON public.gmail_accounts TO anon, authenticated;

REVOKE SELECT ON public.gmail_accounts FROM anon;
REVOKE SELECT ON public.gmail_accounts FROM authenticated;

GRANT SELECT (
  id,
  user_id,
  email_address,
  is_active,
  sync_status,
  last_sync_at,
  last_error,
  token_expires_at,
  created_at,
  updated_at
) ON public.gmail_accounts TO authenticated;

COMMENT ON COLUMN public.gmail_accounts.access_token_encrypted IS
  'Cifrado; so service_role le. O papel authenticated nunca tem SELECT nesta coluna (E004, migration 20261223160000).';
COMMENT ON COLUMN public.gmail_accounts.refresh_token_encrypted IS
  'Cifrado; so service_role le. O papel authenticated nunca tem SELECT nesta coluna (E004, migration 20261223160000).';
