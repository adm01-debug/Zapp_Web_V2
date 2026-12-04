# TC-59 — Cabeçalho: fixar, arquivar, renomear, sair, transferir, estatísticas

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Cabeçalho: fixar, arquivar, renomear, sair, transferir, estatísticas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar as 6 ações persistentes (hoje Fixar/Arquivar disabled e "Performance (em breve)")
- **Prova de hoje**: src/components/team-chat/TeamChatHeader.tsx:250-253 (transferir), :262-266 (renomear), :269-273 (sair), :300-310 (fixar/arquivar) e :167-182 (botão Performance, sem "em breve"); nada disabled. O Panel passa tudo: TeamChatPanel.tsx:109-115 e renderiza as estatísticas de verdade em :135 (TeamPerformancePanel + useTeamPerformance.ts:16-35, lê team_messages). Persistência real: useTeamChatMutations.ts:270-294 faz UPDATE de is_pinned/is_archived na própria membership e trata 0 linhas como erro; transferência pela RPC transfer_team_conversation_ownership (:296-309). Banco oficial: team_conversation_members tem is_pinned e is_archived e a policy UPDATE `tcm_update_own_prefs`. Testes: __tests__/TeamChatPanel.acoes-f66.test.tsx:75-100 e TeamChatHeader.acoes-f66.test.tsx.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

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