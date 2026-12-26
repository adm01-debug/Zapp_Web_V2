-- SEC-SAIDAS_DE_INFORMACAO-15 (fechamento da parte de leitura ampla)
--
-- `playbooks` e `number_reputation` tinham policy de SELECT para
-- `authenticated USING (true)`, ou seja, QUALQUER usuário autenticado lia a
-- tabela inteira. A escrita dessas duas tabelas já era restrita a
-- admin/supervisor ("Admins can manage playbooks", "Admins can update
-- reputation"); a leitura era a única assimetria e é justamente o insumo que
-- o relatório SEC usa para copiar/exportar conteúdo.
--
-- Vínculo correto: o mesmo da escrita — admin/supervisor. Nenhuma das duas
-- tabelas tem tenant_id/departamento/owner por linha (conferido em
-- information_schema no banco vivo), então não existe vínculo mais fino a
-- aplicar; o painel de playbooks já é montado só em SupervisaoView e o
-- NumberReputationMonitor agora só consulta quando o usuário pode governar.
--
-- Sem DROP de tabela, sem DELETE, sem perda de dado: só a policy de SELECT.

DROP POLICY IF EXISTS "Authenticated can view playbooks" ON public.playbooks;

DROP POLICY IF EXISTS "Admins can view playbooks" ON public.playbooks;

CREATE POLICY "Admins can view playbooks"
  ON public.playbooks
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor((SELECT auth.uid())));

DROP POLICY IF EXISTS "Authenticated can view reputation" ON public.number_reputation;

DROP POLICY IF EXISTS "Admins can view reputation" ON public.number_reputation;

CREATE POLICY "Admins can view reputation"
  ON public.number_reputation
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor((SELECT auth.uid())));