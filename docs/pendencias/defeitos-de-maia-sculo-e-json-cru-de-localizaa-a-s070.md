# S070 — Defeitos "De" maiúsculo e JSON cru de localização

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11

## Descrição e origem

Defeitos "De" maiúsculo e JSON cru de localização.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar (corrigidos só na lib; a aba exibia "2 De Outubro De 2026" em JourneyTab.tsx:69-75,138 e truncate(content) cru em useConversationHistoryTimeline.ts:168)
- **Prova de hoje**: A aba Journey hoje delega o cabeçalho de dia e o texto do episódio à lib corrigida: /home/user/Zapp_Web_V2/src/components/inbox/tabs/journey/JourneyTimeline.tsx:151 (`const rotuloDia = formatDayLabel(dia.date)`) e /home/user/Zapp_Web_V2/src/components/inbox/tabs/journey/JourneyEventCard.tsx:138 (`const resumo = safeEventText(event.summary)`); formatDayLabel em /home/user/Zapp_Web_V2/src/lib/journey/model.ts:276 usa `format(dia, "d 'de' MMMM 'de' yyyy")` (minúsculo) e safeEventText (model.ts:313-345) troca JSON de localização por "Localização: …". JourneyTab está montada: /home/user/Zapp_Web_V2/src/components/inbox/chat/ConversationTabContent.tsx:35-36,200. Mappers passam o conteúdo da mensagem por safeEventText (/home/user/Zapp_Web_V2/src/lib/journey/mappers.ts:463,466). Teste do rótulo: /home/user/Zapp_Web_V2/src/components/inbox/tabs/journey/__tests__/JourneyTimeline.test.tsx:63 (`/^Hoje, .+ de .+ de \d{4}$/`). O segundo ponto citado (truncate cru) sobrevive em /home/user/Zapp_Web_V2/src/hooks/chat/useConversationHistoryTimeline.ts:147,217, mas esse hook não tem nenhum importador fora de __tests__ (grep por `from '@/hooks/chat/useConversationHistoryTimeline'` só retorna arquivos de teste) — não chega a nenhuma tela.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Corrigir
- **Existe hoje** (evidência da auditoria): Corrigidos só na lib (formatDayLabel model.ts:269, safeEventText :313); a aba ainda exibe "2 De Outubro De 2026" (JourneyTab.tsx:69-75,138) e truncate(content) cru (useConversationHistoryTimeline.ts:168)
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Defeito visível ao usuário hoje

## Dependências

J12

## Critério de aceite

- Corrigir
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).