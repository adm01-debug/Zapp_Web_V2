-- Corrige o COMMENT de `public.tarefa_times_dp`, que afirma o que esta PR desmente.
--
-- O comentario posto pela migration 20261225210000 diz "[SEM TELA: intencional]" com
-- dois motivos, e os dois nao se sustentam:
--
--   1. "a UI do Tarefas vive em src/vendor/promo-tarefas/, imutavel pelo guard" — verdade
--      sobre o vendor, mas irrelevante: a administracao do de-para nao precisa morar no
--      vendor. Esta PR a poe em src/components/settings/TarefaTimesDpPanel.tsx, na aba
--      Tarefas, que ja e adminOnly.
--   2. "tarefa_quadros, a fonte dos times, tem 0 linhas" — FALSO. `tarefas_aplicar_colaborador`
--      grava o `time_id` encontrado em `acesso_usuario.departamento_id`; `tarefa_quadros`
--      nao entra nessa resolucao. A fonte dos valores de destino nao e `tarefa_quadros`.
--
-- Medido em producao em 27/12/2026: 0 linhas no de-para contra 7 `departamento_id`
-- distintos ja em uso por 12 dos 15 colaboradores de `acesso_usuario`.
--
-- O comentario antigo tambem nao registrava que a tabela nascera sem policy de escrita,
-- o impedimento real para qualquer tela. A migration 20261225220000 desta mesma PR abre
-- INSERT, UPDATE e DELETE para admin/supervisor.

COMMENT ON TABLE public.tarefa_times_dp IS
  'De-para OPCIONAL entre o departamento que vem do Departamento Pessoal (dp_departamento) '
  'e o departamento do Zapp que passa a valer (time_id, texto livre sem FK, so '
  'CHECK (length(btrim(time_id)) > 0)). Lida por tarefas_aplicar_colaborador '
  '(SECURITY DEFINER, sem EXECUTE para authenticated: quem chama e o service_role do '
  'webhook do DP), que grava o time_id encontrado em acesso_usuario.departamento_id; sem a '
  'linha a funcao usa o departamento cru e devolve aviso departamento_sem_de_para, entao a '
  'ausencia de mapeamento nao quebra nada, so deixa o colaborador no departamento do DP. '
  '[COM TELA desde 27/12/2026] src/components/settings/TarefaTimesDpPanel.tsx, na aba '
  'Tarefas (adminOnly), via src/hooks/admin/useTarefaTimesDp.ts: lista cada departamento '
  'de origem com quantos colaboradores dependem dele, poe na frente o que falta mapear, e '
  'cadastra, troca ou remove. Ate 20261225220000 a tabela so tinha a policy de leitura '
  'tarefa_times_dp_ler, entao nenhuma tela conseguia gravar; aquela migration abriu '
  'INSERT, UPDATE e DELETE para is_admin_or_supervisor(auth.uid()). Substitui o texto de '
  '20261225210000, que dizia [SEM TELA: intencional] alegando tarefa_quadros como fonte '
  'dos times: tarefa_quadros nao entra na resolucao do time_id.';
