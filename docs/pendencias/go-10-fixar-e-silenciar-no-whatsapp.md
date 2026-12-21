# GO-10 — fixar e silenciar a conversa no WhatsApp (bloqueado por backend)

**Estado**: trabalho preservado, NÃO integrado. Resgatado das branches de 20/12/2026 durante a auditoria
de zero perda (PR #4177).

## O que existe pronto

- `src/components/inbox/chat/ChatWhatsAppChatMenu.tsx` (implementado na branch `claude/...`) — submenu
  "No WhatsApp" no menu do cabeçalho do chat, com quatro ações (`pinChat`, `unpinChat`, `muteChat`,
  `unmuteChat`), JID completo montado do telefone do contato, silêncio de 8 h em segundos e `notSupported`
  revertido em aviso na tela.
- `src/components/inbox/chat/__tests__/ChatWhatsAppChatMenu.test.tsx` — o contrato de UI (5 casos).

## Por que não foi integrado

O backend não tem as rotas. `supabase/functions/evolution-api/index.ts` é o roteador único da Evolution, e
as quatro ações foram **removidas dele de propósito** — o cabeçalho de
`src/hooks/evolution/useEvolutionMessaging.ts:8-11` registra: "as seis que disparavam (`pinChat`,
`unpinChat`, `starMessage`, `clearChat`, `setDisappearingMessages` e `muteChat`) foram removidas por não
terem tratador na Edge".

Prova objetiva (roda nesta branch):

```bash
grep -n "pinChat\|mute-chat" supabase/functions/evolution-api/index.ts   # nenhuma linha
```

O gate `GO` da Evolution é um proxy restrito: ele responde `notSupported` para as rotas da v2 que não têm
equivalente no `evolution-go-routes` (`index.ts:1382,1584,1637,1745`). Sem uma rota `/chat/pin` no
`evolution-go-routes`, montar a tela entregaria quatro botões que só devolvem "indisponível".

## O que falta para destravar

1. Adicionar `pin-chat` / `unpin-chat` / `mute-chat` / `unmute-chat` ao roteador `evolution-api`
   (proxy para `/chat/...` no Evolution GO), cada um devolvendo `notSupported` quando a instância for v2.
2. Reintroduzir as quatro funções em `src/hooks/evolution/useEvolutionMessaging.ts` com `withToast`.
3. Trazer de volta `ChatWhatsAppChatMenu.tsx` + teste e montá-lo no dropdown do `ChatPanelHeader`, o que
   exige propagar `evolutionInstanceName` até lá (a main não tem essa prop).
4. Rodar `src/components/inbox/chat` e `src/hooks/evolution`.
