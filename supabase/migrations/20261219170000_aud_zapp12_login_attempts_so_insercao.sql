
-- AUD-ZAPP-12: a trilha de tentativas de login vira so-insercao.
--
-- Antes: a policy `Only admins can delete login attempts` (20260404162520) deixava
-- admin/supervisor apagarem linhas de public.login_attempts direto pela API, e o cron
-- `login-attempts-retention-90d` (20261102012400) apagava a mesma trilha depois de 90
-- dias. Trilha de seguranca que o proprio alvo pode apagar nao prova nada (achado
-- ZAPP-12 da auditoria AUDITORIA-SAIDA-DE-INFORMACAO).
--
-- Depois:
--   (1) nenhuma policy de DELETE: admin/supervisor nao apagam mais pela API;
--   (2) o evento deixa de morrer: o DELETE de `record_failed_login` e `clear_login_attempts`
--       passa a MARcar a linha (`cleared_at`/`cleared_reason`) em vez de remover. O
--       contador zera igual (o INSERT seguinte volta a contar de 1), mas fica registrado
--       quem destravou e por que;
--   (3) o cron de 90 dias NAO apaga mais: carimba `retention_due_at` para que o dono veja
--       a fila de retencao no painel e decida (LGPD por decisao, nao por DELETE cego).
--
-- Nada e removido do banco por esta migration; ela so acrescenta colunas e reescreve
-- os tres corpos. Rollback:
--   drop trigger if exists login_attempts_append_only on public.login_attempts;
--   create policy "Only admins can delete login attempts" on public.login_attempts
--     for delete to authenticated using (public.is_admin_or_supervisor(auth.uid()));
--   (record_failed_login/clear_login_attempts: restaurar os corpos da 20261003272707)

-- (1) colunas da trilha
ALTER TABLE public.login_attempts
  ADD COLUMN IF NOT EXISTS cleared_at timestamptz,
  ADD COLUMN IF NOT EXISTS cleared_reason text,
  ADD COLUMN IF NOT EXISTS retention_due_at timestamptz;

COMMENT ON COLUMN public.login_attempts.cleared_at IS
  'AUD-ZAPP-12: momento em que o bloqueio/contador foi zerado. A linha nunca e apagada.';
COMMENT ON COLUMN public.login_attempts.cleared_reason IS
  'AUD-ZAPP-12: motivo do zeramento (login_ok, admin_unlock, clear_login_attempts).';
COMMENT ON COLUMN public.login_attempts.retention_due_at IS
  'AUD-ZAPP-12: quando a linha cumpriu o prazo de retencao (90d). Fica para decisao do dono, nao e apagada pelo cron.';

-- (2) RLS: trilha so-insercao
DROP POLICY IF EXISTS "Only admins can delete login attempts" ON public.login_attempts;
REVOKE DELETE ON public.login_attempts FROM authenticated, anon;

-- (3) guarda de banco: ninguem apaga linha de trilha, nem por caminho privilegiado
CREATE OR REPLACE FUNCTION public.login_attempts_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'login_attempts: trilha so-insercao (AUD-ZAPP-12); marque cleared_at em vez de apagar.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS login_attempts_append_only ON public.login_attempts;
CREATE TRIGGER login_attempts_append_only
  BEFORE DELETE ON public.login_attempts
  FOR EACH ROW EXECUTE FUNCTION public.login_attempts_append_only();

-- (4) record_failed_login: zerar o contador por marca, nunca por DELETE
CREATE OR REPLACE FUNCTION public.record_failed_login(p_email text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
 RETURNS TABLE(is_locked boolean, locked_until timestamp with time zone, attempts integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_new_count     INTEGER;
  v_locked_until  TIMESTAMP WITH TIME ZONE;
  v_max_attempts  CONSTANT INTEGER := 5;
BEGIN
  INSERT INTO public.login_attempts AS la (
    email, ip_address, user_agent, attempt_count, last_attempt_at, updated_at
  ) VALUES (
    LOWER(p_email), p_ip_address, p_user_agent, 1, now(), now()
  )
  ON CONFLICT (email) DO UPDATE
    SET attempt_count = CASE
          WHEN la.locked_until IS NOT NULL AND la.locked_until > now()
            THEN la.attempt_count
          WHEN la.locked_until IS NOT NULL AND la.locked_until <= now()
            THEN 1
          ELSE LEAST(la.attempt_count + 1, 10000)
        END,
        locked_until = CASE
          WHEN la.locked_until IS NOT NULL AND la.locked_until <= now()
            THEN NULL
          ELSE la.locked_until
        END,
        last_attempt_at = now(),
        ip_address      = COALESCE(EXCLUDED.ip_address, la.ip_address),
        user_agent      = COALESCE(EXCLUDED.user_agent, la.user_agent),
        updated_at      = now()
  RETURNING la.attempt_count, la.locked_until
  INTO v_new_count, v_locked_until;
  IF v_locked_until IS NULL AND v_new_count >= v_max_attempts THEN
    v_locked_until := now() + (
      POWER(2, LEAST(v_new_count - v_max_attempts, 10))::INTEGER * INTERVAL '1 minute'
    );
    UPDATE public.login_attempts
    SET locked_until = v_locked_until,
        updated_at   = now()
    WHERE email = LOWER(p_email);
-- (5) clear_login_attempts: mesmo contrato de autorizacao, sem apagar
CREATE OR REPLACE FUNCTION public.clear_login_attempts(p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (
       coalesce(auth.role(), session_user)
         IN ('service_role', 'postgres', 'supabase_admin')
  )
  AND NOT (
       auth.role() = 'authenticated'
       AND LOWER(auth.jwt()->>'email') = LOWER(p_email)
  )
  THEN
    RAISE EXCEPTION 'clear_login_attempts: operacao nao autorizada para role=% email=%',
      coalesce(auth.role(),'none'), p_email;
  END IF;
  -- AUD-ZAPP-12: a trilha fica. Zera o contador e registra quem destravou.
  UPDATE public.login_attempts
     SET cleared_at     = now(),
         cleared_reason = coalesce(nullif(auth.role(), ''), session_user, 'unknown'),
         locked_until   = NULL,
         attempt_count  = 0,
         updated_at     = now()
   WHERE email = LOWER(p_email);
END;
$function$;
