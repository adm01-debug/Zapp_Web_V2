# RES-1 — Delegar tarefa a outra pessoa (assigned_to)

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.1 Tarefas — Plano de Finalização (100) e resíduos

## Descrição e origem

Delegar tarefa a outra pessoa (assigned_to).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.1 Tarefas — Plano de Finalização (100) e resíduos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Delegação (backlog v2)
- **Existe hoje** (evidência da auditoria): Trigger força assigned_to := created_by (MODULO_TAREFAS_QUADRO_DASHBOARD.md:286)
- **Falta**: UI e regra de delegação (reverificado 10/12/2026 — gap maior que só UI: trigger `trg_task_set_assignee` força `assigned_to := created_by` em todo INSERT, `trg_prevent_conversation_task_field_forgery` bloqueia UPDATE direto; a policy `tasks_select_own` só libera SELECT para `created_by` ou admin/supervisor, SEM policy de SELECT por `assigned_to` — mesmo que o front ganhasse um campo de delegação, o destinatário não veria a tarefa pessoal (`contact_id IS NULL`) delegada. `WorkItemSheet.tsx` não tem nenhum controle de responsável. Causa raiz é trivial tecnicamente, mas falta decisão do dono sobre quem pode delegar (todo atendente? só supervisor? para quem?) antes de liberar o trigger, abrir a policy de SELECT e desenhar a UI — reauditorias de 28/11 e 05/12/2026 chegam à mesma conclusão. Doc já classifica "Dependências: decisão de produto".)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O supervisor não consegue passar tarefa para um atendente

## Dependências

decisão de produto

## Critério de aceite

- Delegação (backlog v2)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: UI e regra de delegação (reverificado 10/12/2026 — gap maior que só UI: trigger `trg_task_set_assignee` força `assigned_to := created_by` em todo INSERT, `trg_prevent_conversation_task_field_forgery` bloqueia UPDATE direto; a policy `tasks_select_own` só libera SELECT para `created_by` ou admin/supervisor, SEM policy de SELECT por `assigned_to` — mesmo que o front ganhasse um campo de delegação, o destinatário não veria a tarefa pessoal (`contact_id IS NULL`) delegada. `WorkItemSheet.tsx` não tem nenhum controle de responsável. Causa raiz é trivial tecnicamente, mas falta decisão do dono sobre quem pode delegar (todo atendenteé só supervisoré para quemé) antes de liberar o trigger, abrir a policy de SELECT e desenhar a UI — reauditorias de 28/11 e 05/12/2026 chegam à mesma conclusão. Doc já classifica "Dependências: decisão de produto".)  <!-- r4062 -->
