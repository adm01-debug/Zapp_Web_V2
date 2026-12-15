# C-09 — "Histórico de envio" de mensagem

- **Estado**: ✅ ENTREGUE (13/12/2026 — verificado na main)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

"Histórico de envio" de mensagem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: SL-198 (paridade)
- **Existe hoje** (evidência da auditoria): MessageSendHistorySheet.tsx só em teste
- **Falta**: nada — a entrada existe no menu e abre o sheet
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem diagnóstico de falha de entrega pelo atendente

## Dependências

Nenhuma registrada.

## Critério de aceite

- SL-198 (paridade)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação (13/12/2026)

- `src/components/inbox/chat/MessageHoverToolbar.tsx:7` importa `MessageSendHistorySheet`, `:231-240` põe a entrada **Histórico de envio** no menu (só para `message.sender === 'agent'`) e `:247` monta o sheet;
- prova de ponta a ponta: `src/components/inbox/chat/__tests__/MessageHoverToolbar.historico-envio.test.tsx:166-170` clica na entrada e confirma a abertura;
- o `só em teste` do card descrevia 12/10/2026; a ligação foi feita depois.

<!-- recuperado de r4037 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
- **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
  `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
  renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
  testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.

<!-- recuperado de r4047 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
- **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
  `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
  renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
  testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
- **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
  `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
  renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
  testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.
