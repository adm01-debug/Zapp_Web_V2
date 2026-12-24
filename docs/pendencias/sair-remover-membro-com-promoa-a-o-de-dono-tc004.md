# TC-004 — Sair/remover membro com promoção de dono

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3515
  - `useLeaveConversation` troca o DELETE direto pela RPC `leave_team_group` (promove o membro mais antigo quando sai o último dono; exclui o grupo quando sai o único membro), com toast de cada desfecho e erros nomeados em PT-BR. A remoção já usava `remove_team_member`.
  - UI: "Sair do grupo" aparece também para o criador (header e `GroupManagementDialog`), com aviso de promoção/exclusão na confirmação; dono promovido (member_role owner, não criador) pode remover membros. Renomear segue só do criador (RLS de UPDATE exige `created_by`).
  - Fora: rename pelo dono promovido (exige mudar a policy `team_conversations_update_own` — DDL); `created_by` continua apontando para o criador que saiu. Não verificado em produção com clique real.
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Sair/remover membro com promoção de dono.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Último owner + promoção
- **Existe hoje** (evidência da auditoria): RPCs usam coluna inexistente tcm.role (20261003272707:1017,1035,1313); front faz DELETE direto (useTeamChatMutations.ts:168,190)
- **Falta**: Corrigir RPC e migrar front
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Grupo pode ficar sem dono

## Dependências

Nenhuma registrada.

## Critério de aceite

- Último owner + promoção
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3515) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3515
