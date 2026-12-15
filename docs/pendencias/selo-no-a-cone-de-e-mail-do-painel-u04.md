# U04 — Selo no ícone de e-mail do painel

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.9 E-mail — alertas de não lido (U01–U12)

## Descrição e origem

Selo no ícone de e-mail do painel.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.9 E-mail — alertas de não lido (U01–U12)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar
- **Prova de hoje**: src/components/inbox/contact-details/ContactActionButtons.tsx:70 prop badgeCount no Tile; :101-110 renderiza o selo (data-testid="contact-email-unread-badge", 99+ via textoDoSelo); :143 const { count: unreadEmails } = useContactUnreadEmails(...); :146 emailLabel 'E-mail, N não lidos'; :186-192 o tile Mail recebe badgeCount={emailUnread}. Hook real em src/hooks/gmail/useContactUnreadEmails.ts:54-64 (count exact em email_messages com email_threads!inner, is_read=false, direction='inbound'). Ligado na UI por src/components/inbox/contact-details/ContactHeaderSection.tsx:21,256. Banco oficial tnnnlkbymytvtqngbbqh confirma colunas email_messages.is_read/direction/thread_id e email_threads.contact_id.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Mesmo número
- **Existe hoje** (evidência da auditoria): ContactActionButtons.tsx:153-157 sem selo
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

idem

## Dependências

U02

## Critério de aceite

- Mesmo número
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).