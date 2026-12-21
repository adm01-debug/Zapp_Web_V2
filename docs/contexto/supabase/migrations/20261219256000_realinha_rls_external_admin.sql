DROP POLICY IF EXISTS external_collaborators_admin_all ON public.external_collaborators

DROP POLICY IF EXISTS external_groups_admin_all ON public.external_groups

DROP POLICY IF EXISTS external_channel_routing_admin_all ON public.external_channel_routing

DROP POLICY IF EXISTS external_collaborators_admin_read ON public.external_collaborators

CREATE POLICY external_collaborators_admin_read ON public.external_collaborators
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_groups_admin_read ON public.external_groups

CREATE POLICY external_groups_admin_read ON public.external_groups
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_groups_admin_insert ON public.external_groups

CREATE POLICY external_groups_admin_insert ON public.external_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_groups_admin_update ON public.external_groups

CREATE POLICY external_groups_admin_update ON public.external_groups
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_channel_routing_admin_read ON public.external_channel_routing

CREATE POLICY external_channel_routing_admin_read ON public.external_channel_routing
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_channel_routing_admin_insert ON public.external_channel_routing

CREATE POLICY external_channel_routing_admin_insert ON public.external_channel_routing
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS external_channel_routing_admin_update ON public.external_channel_routing

CREATE POLICY external_channel_routing_admin_update ON public.external_channel_routing
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))
