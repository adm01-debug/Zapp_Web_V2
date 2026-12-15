# L-10 — Distribuição automática por user_settings (round-robin/aleatório/menor carga, timeout)

- **Estado**: ✅ ENTREGUE (13/12/2026 — decisão registrada: distribuição é por fila)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Distribuição automática por user_settings (round-robin/aleatório/menor carga, timeout).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 19.2–19.4 ✅
- **Existe hoje** (evidência da auditoria): Campos só no tipo (src/hooks/system/useUserSettings.ts:27-29); a aba Automação não exibe esses controles (AutomationSettings.tsx só tem transcrição e auto-close) e nenhuma função SQL lê auto_assignment_method
- **Falta**: nada — distribuição configurada por fila; campos por usuário não são expostos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Doc promete escolha de método de distribuição inexistente (a distribuição real é por fila/carteira via triggers)

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 19.2–19.4 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação (13/12/2026)

O card dava duas saídas — remover do doc ou implementar. A saída tomada foi **por fila**, e ela existe:

- `src/components/queues/queueDistribution.ts` define `least_busy | round_robin | skill` e o CHECK `queues_distribution_check` no banco;
- `EditQueueDialog`/`QueueCard` editam e mostram a estratégia, com testes (`EditQueueDialog.roteamento.test.tsx`, `QueueCard.roteamento.test.tsx`);
- `src/hooks/system/useUserSettings.ts` **não** expõe `auto_assignment_method` — teste que trava isso em `src/hooks/__tests__/useUserSettings.test.tsx:150-153`;
- `AutomationSettings.tsx:47-58` não promete distribuição: aponta a aba Roteamento, e o teste `settings/__tests__/AutomationSettings.test.tsx:236-244` trava que os controles falsos (*Habilitar atribuição automática*, *Método de distribuição*) não voltem;
- a coluna `user_settings.auto_assignment_method` fica só no banco/tipos, sem leitor.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: DIVERGENTE  <!-- main -->
- **Falta**: remover do doc ou implementar  <!-- main -->
- **Estado**: ✅ ENTREGUE (implementado por outro caminho; conferido em 13/12/2026)  <!-- r4034 -->
- **Falta**: nada funcional. Sobra limpeza opcional dos 3 campos legados de `user_settings` (exige DDL).  <!-- r4034 -->
- **Verificado em 13/12/2026**: a configuração de distribuição existe **na fila**, não em  <!-- r4034 -->
- [r4034]   `user_settings`: `src/components/queues/CreateQueueDialog.tsx` e `EditQueueDialog.tsx` expõem
- [r4034]   "Método de distribuição" (`round_robin` / `least_busy` / `skill`), `QueueCard.tsx` mostra o método
- [r4034]   ativo e há testes (`EditQueueDialog.roteamento.test.tsx`, `QueueCard.roteamento.test.tsx`).
- [r4034]   No banco de produção existem as funções que executam cada método: `auto_assign_contact`,
- [r4034]   `auto_assign_to_queue_agent`, `reassign_overloaded_agents` (menor carga),
- [r4034]   `reassign_absent_agents`, `skill_based_assign` (por habilidade).
- [r4034]   Os campos `auto_assignment_enabled` / `auto_assignment_method` / `inactivity_timeout` de
- [r4034]   `user_settings` são legado sem leitor — não são anunciados em UI.
