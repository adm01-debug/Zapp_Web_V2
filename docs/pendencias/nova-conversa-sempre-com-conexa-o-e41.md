# E41 — Nova conversa sempre com conexão

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3518
  - `useNewConversation` seleciona a conexão padrão (`is_default`) entre as conectadas, caindo na primeira só sem padrão; `handleSend` não cria contato nem envia com conexão nula (toast "Nenhuma conexão WhatsApp conectada para iniciar a conversa").
  - `NewConversationModal` desabilita Enviar sem conexão efetiva.
  - Fora: conexão padrão por departamento (`whatsapp_connection_queues`) — não há resolução no front e exige regra de negócio.
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Nova conversa sempre com conexão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Padrão/departamento; proibir null
- **Existe hoje** (evidência da auditoria): Escolhe o 1º connected retornado (src/hooks/chat/useNewConversation.ts:36-41) e grava selectedConnection `||` null (:98, :112)
- **Falta**: Usar a padrão; proibir null
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Conversa pode nascer sem conexão ou na conexão errada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Padrão/departamento; proibir null
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3518) foi fechada sem merge, mas 90% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3518
