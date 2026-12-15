# Regras de domínio que o código não deixa óbvio — referência para agentes

Ler quando mexer em Talk X/campanhas, contatos, convites de departamento ou no inbox.

## Talk X / Campanhas

- Fixtures de E2E em produção — **não apagar:** conexão `e2e0e2e0-0000-4000-a000-e2e000000001`
  (status `connected`), segmento `621521f3-e9c9-49c2-834e-cea07545d476`, contato
  `04dff4dc-c6b1-4283-ac22-bd8639804759` ("[E2E] Contato de teste - nao apagar"). Sem eles,
  `talkx.spec.ts`, `conversation.spec.ts` e `messaging.spec.ts` falham.
- A conexão `[E2E] Conexão WhatsApp Teste` (`instance_id = E2E_FIXTURE`) também é fixture — não apagar.
- `talkx_campaigns.delivered_count` só muda por `record_talkx_recipient_receipt` (recibo `delivered`, mesma
  transação do destinatário). Não chame `talkx_increment_delivered` (legada, não idempotente).
- Texto de reserva de mensagem interativa: vale o helper TS da edge `talkx-send`; `talkx_campaign_send_payload`
  é só espelho SQL. Ranking e KPIs de template: `talkx_template_library_stats`/`talkx_template_stats` (X091).
- Histórico mensal dos KPIs da biblioteca de segmentos (`talkx_segment_library_history`): job diário
  `talkx-segment-library-history-daily` (migration `20261209031400`).

## Contatos — critério de contato visível (decisão D4)

- **Contato visível** = `deleted_at IS NULL` + `is_lid_legacy = false` + `phone ~ '^[0-9]{10,15}$'`.
- `search_contacts(..., include_legacy boolean DEFAULT false)` e `contacts_count_by_type(include_legacy boolean DEFAULT false)`
  aplicam o critério quando `include_legacy` é falso (migration `20260930450000`). O front só envia
  `include_legacy: true` com o toggle "Mostrar legados" ligado (`localStorage` `contact-show-legacy`);
  `useContactsKpi(includeLegacy)` repete o filtro para KPI Total == aba "Todos".
- Mudar o critério = mudar os três juntos: migration + `CONTACT_VISIBLE_PHONE_PATTERN` em
  `src/hooks/crm/contactsAggregates.ts` + `scripts/db-audit/contacts-legacy-visibility.test.sh`.
- **Seis tipos canônicos, e só eles**: `cliente`, `fornecedor`, `transportadora`, `colaborador`,
  `prestador_servico`, `parceiro` (`CONTACT_TYPES` em `src/utils/whatsappFileTypes.ts:285`). `Lead`,
  `Sicoob Gifts` e `Outros` foram **extintos** pelas decisões D2/D4 do plano Contatos 100 — spec antiga
  que ainda os cita está substituída; não reintroduzir tipo.
- **Sicoob (decisão D2)**: a ponte Sicoob está desligada — trigger `notify_sicoob_on_reply` dropado
  (`20260929380000`) e edges `sicoob-bridge*` órfãs. Não recriar canal, trigger, tipo de contato nem
  webhook Sicoob; resposta ao cliente é pelo WhatsApp normal.
- **Excluir contato = RPC `delete_contact(p_id)`** (ou `delete_contacts(p_ids[])` em lote), nunca `DELETE`
  direto na tabela: a RPC faz soft delete (`contacts.deleted_at = now()`), checa `can_edit_contact` e
  apaga as marcas do copiloto na mesma transação (LGPD, CV-115). Front chama em
  `src/components/contacts/useContactsCRUD.ts:251`.
- **Ícone e cor de cada tipo têm fonte única**: `src/components/contacts/contactTypeConfig.tsx`
  (`CONFIG` por tipo, sempre token do `tokens.css`, nunca hex/HSL solto) e a ordem canônica em
  `contactTypeOrder.ts`. Componente novo não duplica cor/ícone — importa daqui.

## Convites de departamento (Team Chat)

- O convite vive em `department_invitations` — a tabela que o aceite (`accept_department_invite`) lê.
  `department_invites` é legada (0 linhas em produção; nenhuma função do banco a referencia): o app **não**
  deve ler nem escrever nela, e o fluxo canônico é `department_invitations` + RPCs `create_department_invite` /
  `accept_department_invite`. A tabela fica só pelas guardas de RLS/CI. Decisão de produto: **somente admin** cria e apaga convites.
  Detalhes em `src/hooks/team-chat/README.md` (contrato verificado por `__tests__/contratosModulo.test.ts`).

## UI

- Painel escuro do inbox: use o token `--inbox-panel-bg` (classe `bg-inbox-panel`, definida por tema
  em `src/styles/tokens.css`), nunca `bg-black` literal — `bg-black` fixo já deixou texto preto sobre
  fundo preto no light/alto-contraste.
- Renomear rótulo ≠ renomear id: ids internos de aba (`orders`, `history`) ficam; quem renomear id
  precisa de `TAB_REDIRECTS` em `useInboxUIState.ts` (precedente `reminders → tasks`). Estatísticas de
  contato não têm série histórica própria: só mostre % de variação quando a janela anterior vier de
  query real no banco (precedente `#1640`, SalesView/Journey) — nunca derive de série inexistente nem
  hardcode o número. A lição antiga ("não reintroduzir %") virou falso-negativo depois de `#1640`.

## Assinatura de e-mail

- `email_signatures` é dado pessoal: só o dono lê, cria, edita e exclui (RLS "own", sem acesso de staff).
  Vários por usuário, no máximo uma padrão (índice único parcial), HTML até 20000 caracteres.
- UI: Configurações → Conta e segurança → Assinatura de e-mail (`EmailSignaturesSettings`). O HTML é
  sanitizado com `sanitizeEmailHtml` antes de salvar. O compositor (`EmailComposer`) anexa a padrão ao final
  (separador `-- `) em e-mail novo, resposta e encaminhamento; não aplica sobre rascunho restaurado; o
  seletor "Assinatura" troca ou remove antes de enviar.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Seis tipos canônicos, e só eles**: `cliente`, `fornecedor`, `transportadora`, `colaborador`,
  `prestador_servico`, `parceiro` (`CONTACT_TYPES` em `src/utils/whatsappFileTypes.ts:285`). `Lead`,
  `Sicoob Gifts` e `Outros` foram **extintos** pelas decisões D2/D4 do plano Contatos 100 — spec antiga
  que ainda os cita está substituída; não reintroduzir tipo.
- **Sicoob (decisão D2)**: a ponte Sicoob está desligada — trigger `notify_sicoob_on_reply` dropado
  (`20260929380000`) e edges `sicoob-bridge*` órfãs. Não recriar canal, trigger, tipo de contato nem
  webhook Sicoob; resposta ao cliente é pelo WhatsApp normal.
- **Excluir contato = RPC `delete_contact(p_id)`** (ou `delete_contacts(p_ids[])` em lote), nunca `DELETE`
  direto na tabela: a RPC faz soft delete (`contacts.deleted_at = now()`), checa `can_edit_contact` e
  apaga as marcas do copiloto na mesma transação (LGPD, CV-115). Front chama em
  `src/components/contacts/useContactsCRUD.ts:251`.
- **Ícone e cor de cada tipo têm fonte única**: `src/components/contacts/contactTypeConfig.tsx`
  (`CONFIG` por tipo, sempre token do `tokens.css`, nunca hex/HSL solto) e a ordem canônica em
  `contactTypeOrder.ts`. Componente novo não duplica cor/ícone — importa daqui.
  contato não têm série histórica própria: só mostre % de variação quando a janela anterior vier de
  query real no banco (precedente `#1640`, SalesView/Journey) — nunca derive de série inexistente nem
  hardcode o número. A lição antiga ("não reintroduzir %") virou falso-negativo depois de `#1640`.
