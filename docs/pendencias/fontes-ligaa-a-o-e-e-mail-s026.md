# S026 — Fontes ligação e e-mail

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11

## Descrição e origem

Fontes ligação e e-mail.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar ao timeline (hooks existem sem consumidor) — item duplicado de S019
- **Prova de hoje**: Mesmo escopo e mesma prova do S019 (os dois arquivos têm descrição, planejado, falta e critério idênticos): src/hooks/chat/journey/useJourneyTimeline.ts:65-66, :697-698 e :719-720 consomem useJourneyCalls/useJourneyEmails; src/lib/journey/mappers.ts:542-573 e :620-633 convertem em eventos call_*/email_*; src/components/inbox/tabs/JourneyTab.tsx:64 e :232 renderizam. Consultas reais a public.calls (useJourneyCalls.ts:115) e public.email_messages (useJourneyEmails.ts:114), ambas existentes com policies no projeto tnnnlkbymytvtqngbbqh.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Consultas calls, email_threads/messages
- **Existe hoje** (evidência da auditoria): Hooks existem sem consumidor
- **Falta**: Ligar ao timeline
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Journey não mostra ligações nem e-mails

## Dependências

J07/J08

## Critério de aceite

- Consultas calls, email_threads/messages
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).