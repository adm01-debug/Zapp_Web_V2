-- Policies de escrita em `public.tarefa_times_dp`, o de-para de departamentos do DP.
--
-- A tabela nasceu so com leitura (`tarefa_times_dp_ler`, SELECT para quem tem
-- `tarefas_meu_colaborador_id()`), entao cadastrar um de-para era operacao de banco:
-- nenhuma tela podia gravar. Medido em producao em 27/12/2026: 0 linhas no de-para e
-- 7 `departamento_id` distintos ja em uso por 12 dos 15 colaboradores de
-- `acesso_usuario`, ou seja, os 7 departamentos de origem seguem sem traducao.
--
-- Efeito da ausencia: `public.tarefas_aplicar_colaborador` procura o `time_id` do
-- departamento e, sem a linha, cai no `coalesce` e usa o departamento cru do DP,
-- devolvendo `'aviso': 'departamento_sem_de_para'`.
--
-- Escrita so para admin/supervisor, pelo mesmo `is_admin_or_supervisor(auth.uid())` que
-- o resto do painel de configuracao usa. A leitura continua como esta: quem e
-- colaborador le o de-para, mas so admin muda.

ALTER TABLE public.tarefa_times_dp ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tarefa_times_dp_admin_inserir ON public.tarefa_times_dp;
CREATE POLICY tarefa_times_dp_admin_inserir
  ON public.tarefa_times_dp
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS tarefa_times_dp_admin_atualizar ON public.tarefa_times_dp;
CREATE POLICY tarefa_times_dp_admin_atualizar
  ON public.tarefa_times_dp
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS tarefa_times_dp_admin_apagar ON public.tarefa_times_dp;
CREATE POLICY tarefa_times_dp_admin_apagar
  ON public.tarefa_times_dp
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

-- Sem estes grants o PostgREST recusa antes de a policy ser avaliada.
GRANT INSERT, UPDATE, DELETE ON public.tarefa_times_dp TO authenticated;
