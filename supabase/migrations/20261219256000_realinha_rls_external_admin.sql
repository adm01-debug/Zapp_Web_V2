-- Realinha o RLS das tabelas external_* ao que as migrations declaram.
--
-- Causa: `20261214120000_external_send_message.sql:121-157` declara 7 policies
-- separadas (`_read` em SELECT, `_insert` em INSERT, `_update` em UPDATE), mas
-- o banco oficial tem uma unica policy por tabela, `<tabela>_admin_all`, com
-- `FOR ALL` (polcmd = '*'). Essas tres nasceram fora das migrations: nenhuma
-- versao do ledger as cria, e `20261214120000` esta registrada com
-- `statements = NULL`. O guard `src/lib/__tests__/rlsSchemaGuard.test.ts`
-- compara o resolvedor das migrations com o manifest do banco e reprova por
-- causa dessa divergencia.
--
-- Decisao: o declarado vence. `FOR ALL` inclui DELETE, que nenhuma policy do
-- repositorio concede e nenhum consumidor usa: em `src/` e
-- `supabase/functions/` nao ha um so `.delete()` nessas tres tabelas
-- (`src/hooks/admin/useExternalEcosystem.ts:212-213` so faz `.select(...)`), e
-- a edge `external-send-message` escreve com service_role, que ignora RLS.
-- Restaurar as policies separadas devolve o menor privilegio sem tirar nenhuma
-- operacao que o produto exerca hoje.
--
-- Reexecutavel: `DROP POLICY IF EXISTS` antes de cada `CREATE POLICY`.
-- rollback: `drop policy ...; create policy <tabela>_admin_all on <tabela> for
-- all to authenticated using (public.is_admin_or_supervisor(auth.uid())) with
-- check (public.is_admin_or_supervisor(auth.uid()));` por tabela.

DROP POLICY IF EXISTS external_collaborators_admin_all ON public.external_collaborators;
DROP POLICY IF EXISTS external_groups_admin_all ON public.external_groups;
DROP POLICY IF EXISTS external_channel_routing_admin_all ON public.external_channel_routing;

DROP POLICY IF EXISTS external_collaborators_admin_read ON public.external_collaborators;
CREATE POLICY external_collaborators_admin_read ON public.external_collaborators
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_groups_admin_read ON public.external_groups;
CREATE POLICY external_groups_admin_read ON public.external_groups
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_groups_admin_insert ON public.external_groups;
CREATE POLICY external_groups_admin_insert ON public.external_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_groups_admin_update ON public.external_groups;
CREATE POLICY external_groups_admin_update ON public.external_groups
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_channel_routing_admin_read ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_read ON public.external_channel_routing
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_channel_routing_admin_insert ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_insert ON public.external_channel_routing
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_channel_routing_admin_update ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_update ON public.external_channel_routing
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
