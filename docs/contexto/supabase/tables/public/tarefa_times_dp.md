# public.tarefa_times_dp

> De-para OPCIONAL entre o departamento que vem do Departamento Pessoal (dp_departamento) e o departamento do Zapp que passa a valer (time_id, texto livre sem FK, so CHECK (length(btrim(time_id)) > 0)). Lida por tarefas_aplicar_colaborador (SECURITY DEFINER, sem EXECUTE para authenticated: quem chama e o service_role do webhook do DP), que grava o time_id encontrado em acesso_usuario.departamento_id; sem a linha a funcao usa o departamento cru e devolve aviso departamento_sem_de_para, entao a ausencia de mapeamento nao quebra nada, so deixa o colaborador no departamento do DP. [COM TELA desde 27/12/2026] src/components/settings/TarefaTimesDpPanel.tsx, na aba Tarefas (adminOnly), via src/hooks/admin/useTarefaTimesDp.ts: lista cada departamento de origem com quantos colaboradores dependem dele, poe na frente o que falta mapear, e cadastra, troca ou remove. Ate 20261227050000 a tabela so tinha a policy de leitura tarefa_times_dp_ler, entao nenhuma tela conseguia gravar; aquela migration abriu INSERT, UPDATE e DELETE para is_admin_or_supervisor(auth.uid()). Substitui o texto de 20261225210000, que dizia [SEM TELA: intencional] alegando tarefa_quadros como fonte dos times: tarefa_quadros nao entra na resolucao do time_id.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `dp_departamento` | `text` | não |  |  |  |
| 2 | `time_id` | `text` | não |  |  |  |
| 3 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_times_dp_dp_departamento_check | CHECK | `CHECK (length(btrim(dp_departamento)) > 0)` |  |  | sim |
| tarefa_times_dp_pkey | PRIMARY KEY | `PRIMARY KEY (dp_departamento)` |  |  | sim |
| tarefa_times_dp_time_id_check | CHECK | `CHECK (length(btrim(time_id)) > 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_times_dp_pkey | btree | dp_departamento | sim | sim |  | `CREATE UNIQUE INDEX tarefa_times_dp_pkey ON public.tarefa_times_dp USING btree (dp_departamento)` |


## Policies (RLS)

### `tarefa_times_dp_admin_apagar`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK |  |

### `tarefa_times_dp_admin_atualizar`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK | `is_admin_or_supervisor(auth.uid())` |

### `tarefa_times_dp_admin_inserir`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_supervisor(auth.uid())` |

### `tarefa_times_dp_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(tarefas_meu_colaborador_id() IS NOT NULL)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
