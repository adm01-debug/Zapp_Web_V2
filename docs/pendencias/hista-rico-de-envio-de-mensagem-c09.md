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
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: ligar no menu da mensagem
<!-- origem 3853 --> - **Estado**: ENTREGUE
<!-- origem 3853 --> - **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
<!-- origem 3853 --> - **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
<!-- origem 3853 -->   `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
<!-- origem 3853 -->   renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
<!-- origem 3853 -->   testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.
<main perdedor> - **Estado**: ENTREGUE
<main perdedor> - **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
<main perdedor> - **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
<main perdedor>   `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
<main perdedor>   renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
<main perdedor>   testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
<main perdedor> - **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Falta**: ligar no menu da mensagem
<!-- origem 4013 --> - **Estado**: ENTREGUE
<!-- origem 4013 --> - **Falta**: nada — ligado ao menu da mensagem (verificado 12/12/2026).
<!-- origem 4013 --> - **Nota**: `src/components/inbox/chat/MessageHoverToolbar.tsx` (o dono do menu ⋮ da mensagem) importa o
<!-- origem 4013 -->   `MessageSendHistorySheet`, guarda o estado em `historyOpen`, abre pelo item "Histórico de envio" (linha 221) e
<!-- origem 4013 -->   renderiza o sheet (linha 235). Coberto por `__tests__/MessageHoverToolbar.historico-envio.test.tsx` e pelos dois
<!-- origem 4013 -->   testes do próprio sheet (`MessageSendHistorySheet.test.tsx` e `.tentativas.test.tsx`).
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — o componente deixou de ser órfão: grep por `MessageSendHistory` mostra `MessageHoverToolbar.tsx` importando e instanciando; nenhuma tela ficou sem o menu.
