# CT-082 — Trocar responsável 1 a 1 com histórico

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3516
  - A ficha do contato (`ContactDetailPanel.tsx`) ganhou "Trocar responsável" (`TrocarResponsavelDialog.tsx`): lista os atendentes ativos (`useAgents`), grava `assigned_to` só daquele contato pelo mesmo caminho do lote (`applyContactFieldUpdate`), avisa recusa de permissão (RLS ou gatilho 42501) sem anunciar sucesso, recarrega a lista e a aba Histórico. A ação some quando `can_delete=false`.
  - O histórico vem do gatilho `trg_log_assignment_change` já existente; nenhuma migration.
  - Fora: `performed_by` do gatilho grava o novo dono, não quem trocou (exige DDL, decisão do dono); a timeline não mostra de/para; o "Atribuir" em massa segue sem lista de atendentes (`ContactsView` não passa `availableAgents`). Não verificado em navegador com dado real.
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Trocar responsável 1 a 1 com histórico.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Com histórico
- **Existe hoje** (evidência da auditoria): Atribuição em massa sem histórico (BulkActionsBar.tsx:123)
- **Falta**: Histórico + 1 a 1
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem rastreio de troca de carteira

## Dependências

Nenhuma registrada.

## Critério de aceite

- Com histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3516
