# C-09 — "Histórico de envio" de mensagem

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

"Histórico de envio" de mensagem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: SL-198 (paridade)
- **Existe hoje** (evidência da auditoria): MessageSendHistorySheet.tsx só em teste
- **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
- **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
  `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
  renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
  testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.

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