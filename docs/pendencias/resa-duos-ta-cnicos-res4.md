# RES-4 — Resíduos técnicos

- **Estado**: IMPLEMENTADO (12/12/2026 — limpeza executada na branch `claude/chore-res4-limpeza-tarefas-261212-1719`)
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.1 Tarefas — Plano de Finalização (100) e resíduos

## Descrição e origem

Resíduos técnicos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.1 Tarefas — Plano de Finalização (100) e resíduos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Limpeza da auditoria de 29/09
- **Existe hoje** (evidência da auditoria): update() ignora status; WIP contado no global; sem índice em completed_at/position; import Filter morto (src/components/tasks/TasksModule.tsx:3); alias useMyWorkItemsBadge sem consumidor (src/hooks/tasks/useMyWorkItems.ts:715)
- **Falta**: Limpeza
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Nenhum visível ao usuário

## Dependências

Nenhuma registrada.

## Critério de aceite

- Limpeza da auditoria de 29/09
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- **Import morto removido**: `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx:3` importava `Filter` de `lucide-react` e usava só `AlertTriangle` (`:312`). Agora importa apenas `AlertTriangle`.
- **"update() ignora status" fechado no tipo**: `WorkItemInput.status` (`useMyWorkItems.ts:97`) existia, mas `toDbPatch` (`:153`) e `toItemPatch` (`:166`) o descartavam em silêncio. Novo `UpdatePatch = Omit<Partial<WorkItemInput>, 'status'>` (`:114`) tipa `toDbPatch`, `toItemPatch`, a mutation de update (`:330`), `hook.update` (`:557`) e `WorkItemSheet.onSave` (`shared/WorkItemSheet.tsx:91`). Mudança de coluna continua exclusiva da máquina de estados (`move`), que valida destino, motivo de espera e limite de WIP (`workItemMachine.ts:37-47`).
- **Já entregue antes desta rodada**: índices `idx_conversation_tasks_owner_status_completed` (`supabase/migrations/20261010180000_conversation_tasks_owner_status_completed_idx.sql:7`) e `idx_conversation_tasks_owner_status_position` (`20261010180001:10`) — o resíduo "sem índice em completed_at/position" está resolvido no banco.
- **WIP não é global**: `countDoing(hook.items)` (`TasksModule.tsx:102`) conta só os itens do próprio usuário, que é o escopo de `useMyWorkItems` — não há contagem da carteira inteira.
- **Mantido de propósito**: `useMyWorkItemsBadge` (`useMyWorkItems.ts:625`) é alias de compat documentado ("consumidores que só precisam do número") reexportado por `src/vendor/promo-tarefas/index.ts:51` e `useMyTasks.ts:2` — é contrato público do pacote vendorizado, não resíduo.
- **Caminhos do ledger desatualizados**: o módulo migrou para `src/vendor/promo-tarefas/` na #3717 (RB-007); `Contact360Helpers.tsx` vive em `src/components/inbox/contact-details/`.
- **Verificado**: `bun run typecheck` exit 0 (`tsc -b --force`); `bunx vitest run src/vendor/promo-tarefas/components/tasks src/vendor/promo-tarefas/hooks/tasks` → 62 arquivos, 686 testes passando.
