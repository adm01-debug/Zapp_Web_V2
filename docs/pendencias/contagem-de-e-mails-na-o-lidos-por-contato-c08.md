# C-08 — Contagem de e-mails não lidos por contato

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Contagem de e-mails não lidos por contato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: PLANO_EMAIL_ALERTAS U02 (área 04)
- **Existe hoje** (evidência da auditoria): src/hooks/gmail/useContactUnreadEmails.ts só em teste
- **Falta**: ligar ao badge do contato
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente não vê e-mail pendente do cliente no chat

## Dependências

Nenhuma registrada.

## Critério de aceite

- PLANO_EMAIL_ALERTAS U02 (área 04)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## ✅ Entregue (reverificado em 05/12/2026)

O hook deixou de ser só de teste: `useContactUnreadEmails` (contagem exata no banco, `head: true`) é
chamado em `src/components/inbox/RealtimeInboxView.tsx:225` e alimenta `emailUnread` da barra de abas
(L.419) → `ConversationTabs` (L.143) → `EmailUnreadChip`, que só aparece com `count > 0`; o clique abre
o módulo de E-mail na conversa do contato (`abrirEmailDoContato`, L.226, `navigateToView('email-chat', …)`).

Prova: `npx vitest run src/components/inbox/__tests__/RealtimeInboxView.emailChip.test.tsx src/hooks/gmail`
— **26/26 verdes** (contagem certa no chip, clique levando ao e-mail, e nenhum chip com 0 ou erro).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
