# X067 — Envio de teste com trilha e limite

- **Estado**: ENTREGUE
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Envio de teste com trilha e limite.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkx_test_sends + 5/10 min
- **Existe hoje** (evidência da auditoria): Teste existe (TalkXTemplateEditor.tsx:157); tabela/limite = 0
- **Falta**: Migration + edge
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Testes sem limite nem registro

## Dependências

X019

## Critério de aceite

- talkx_test_sends + 5/10 min
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência byte-a-byte — 06/12/2026

Entregue pelo trabalho anterior; conferido linha a linha agora:

- **Tabela de trilha** — `supabase/migrations/20261009120000_talkx_test_sends.sql`
  cria `public.talkx_test_sends` com RLS, policies de leitura (dono/admin) e escrita
  (service_role), e semeia `talkx_settings.test_send_limit = 5`.
- **Retenção** — `20261102052200_talkx_retencao_guarda_e_test_sends_90.sql` (90 dias).
- **Limite 5 / 10 min** — `supabase/functions/talkx-send/index.ts:261-280`: lê
  `test_send_limit`, conta `talkx_test_sends` na janela e responde **429**
  "Limite de envios de teste atingido".
- **Trilha gravada em sucesso E falha** — `talkx-send/index.ts:347-366` insere em
  `talkx_test_sends` (com log `test_send_audit_failed` se o insert falhar).
- **UI** — `src/components/talkx/tracking/TalkXTestSendCard.tsx` +
  `src/components/talkx/tracking/talkxTestSend.ts` (cartão de acompanhamento do teste).

Produção conferida por REST: `talkx_test_sends` → 200, `talkx_test_send_claims` → 200,
`talkx_settings.test_send_limit` = `5`.
