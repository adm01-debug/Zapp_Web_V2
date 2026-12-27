ALTER TABLE public.tarefa_times_dp ENABLE ROW LEVEL SECURITY

DROP POLICY IF EXISTS tarefa_times_dp_admin_inserir ON public.tarefa_times_dp

CREATE POLICY tarefa_times_dp_admin_inserir
  ON public.tarefa_times_dp
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS tarefa_times_dp_admin_atualizar ON public.tarefa_times_dp

CREATE POLICY tarefa_times_dp_admin_atualizar
  ON public.tarefa_times_dp
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

DROP POLICY IF EXISTS tarefa_times_dp_admin_apagar ON public.tarefa_times_dp

CREATE POLICY tarefa_times_dp_admin_apagar
  ON public.tarefa_times_dp
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

GRANT INSERT, UPDATE, DELETE ON public.tarefa_times_dp TO authenticated
