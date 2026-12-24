# TC-76 — Badge "Teams" na barra lateral

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3488
  - O badge "Teams" agora conta com o módulo fechado: `useTeamUnreadTotal` usa a RPC `get_team_inbox` em chave própria (`queryKeys.unreadTotal`) e realtime em `team_messages` e `team_conversation_members` (debounce de 500 ms, recontagem na reconexão). Com o Team Chat aberto continua somando o inbox em cache, sem consulta extra.
  - Ao fechar o Team Chat a chave própria recebe na hora a soma do inbox e é invalidada, então a RPC reconta (inclui mensagens que chegaram com o módulo aberto em conversas não abertas); o mark-read também invalida o total. O cache do inbox sem observer não é lido. Mesmo item que F83 e SL-043, fechados na mesma PR.
  - Fora: comportamento em produção não foi conferido no navegador (só testes unitários, com o staleTime de 5 min do app); na troca aberto→fechado pode aparecer por um instante o total antigo antes da soma do inbox; cada aba logada passa a manter 2 canais realtime a mais enquanto o Team Chat está fechado.
- **Prioridade**: P1
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Badge "Teams" na barra lateral.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contador com módulo fechado
- **Existe hoje** (evidência da auditoria): useTeamUnreadTotal.ts:19 + teste, sem consumidor; Sidebar.tsx:146-149 só inbox/tarefas
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mensagem interna passa despercebida

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contador com módulo fechado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3488
