-- F12/R9 — "Nada lê profiles.role": a última peça que ainda lia a coluna legada
-- diretamente era a policy talkx_test_sends_owner_admin_read, criada em
-- 20261009120000_talkx_test_sends.sql e tornada alcançável em
-- 20261127160000_talkx_test_sends_grant_read.sql:
--   USING (auth.uid() = created_by OR auth.uid() IN (SELECT id FROM profiles WHERE role = 'admin'))
--
-- Confirmado no banco oficial (SELECT): `profiles.role` e `user_roles.role` já
-- DIVERGEM — 2 perfis são admin só em `profiles.role` e 2 outros perfis são
-- admin só em `user_roles` (o problema que o próprio item descreve: "Admin por
-- user_roles pode ser negado" e, no outro sentido, um admin legado que não é
-- mais admin de verdade continuaria lendo os envios de teste de qualquer um).
--
-- Todas as policies irmãs do mesmo padrão "owner ou admin" (scheduled_report_configs,
-- campaign_ab_variants) já usam is_admin()/is_admin_or_supervisor() — esta
-- policy ficou para trás. A correção troca só o lado do admin pelo helper
-- canônico, sem tocar na parte de dono (auth.uid() = created_by).
--
-- Rollback: recriar com a condição antiga
--   CREATE POLICY talkx_test_sends_owner_admin_read ON public.talkx_test_sends
--     FOR SELECT TO authenticated
--     USING (auth.uid() = created_by OR auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin'));

DROP POLICY IF EXISTS talkx_test_sends_owner_admin_read ON public.talkx_test_sends;

CREATE POLICY talkx_test_sends_owner_admin_read ON public.talkx_test_sends
  FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = created_by
    OR public.is_admin((SELECT auth.uid()))
  );
