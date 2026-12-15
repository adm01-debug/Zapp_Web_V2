# F66 — Cabeçalho: fixar, arquivar, renomear, sair, transferir, estatísticas

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3496
  - Fixar/Arquivar viraram ações reais no menu do cabeçalho (grava `is_pinned`/`is_archived` da própria membership; 0 linhas vira erro). A lista põe fixadas no topo e tira arquivadas de "Todos" (novo filtro "Arquivadas").
  - Renomear e Sair abrem o `GroupManagementDialog` (agora montado, com o membro identificado pelo `profile_id`); "Transferir propriedade" abre o `TransferConversationDialog` (só grupo, para criador ou admin/supervisor). Estatísticas/performance já estavam ligadas.
  - "Remover membro" no `GroupManagementDialog` chama a RPC `remove_team_member` (SECURITY DEFINER: dono ou criador do grupo). O DELETE direto antigo esbarrava na policy `tcm_delete_own_or_admin` e o criador comum sempre recebia erro; cada exceção da RPC (`not_authorized`, `target_not_a_member`, `cannot_remove_owner`, `cannot_remove_self` etc.) tem toast próprio.
  - Fora: excluir grupo (não exposto), o badge de não lidas ainda conta conversas arquivadas, e o renomear segue sem checar 0 linhas. Sem ensaio em produção (sem migration: colunas, policy e GRANT já existem).
- **Prioridade**: P1
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Cabeçalho: fixar, arquivar, renomear, sair, transferir, estatísticas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 6 ações persistentes
- **Existe hoje** (evidência da auditoria): TeamChatHeader.tsx:266-272 Fixar/Arquivar disabled; :150-156 "Performance (em breve)"; Panel não passa onToggleStats/onTransfer/onRenameGroup/onLeaveGroup (TeamChatPanel.tsx:101-105)
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Usuário não consegue organizar nem sair de grupos

## Dependências

Nenhuma registrada.

## Critério de aceite

- 6 ações persistentes
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3496) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3496
