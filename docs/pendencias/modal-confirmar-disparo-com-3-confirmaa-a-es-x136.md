# X136 — Modal "Confirmar disparo" com 3 confirmações

- **Estado**: ✅ ENTREGUE (conferido em 04/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Modal "Confirmar disparo" com 3 confirmações.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 3 caixas gravadas
- **Existe hoje** (evidência da auditoria): Checkboxes (TalkXWizardDelivery.tsx:238); só confirm_consent gravado; base legal não é escolhida
- **Falta**: Persistir as 3
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem prova de confirmação

## Dependências

X121

## Critério de aceite

- 3 caixas gravadas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — conferido no código em 04/12/2026: ✅ JÁ ENTREGUE

As 3 confirmações existem, são **exigidas** e são **gravadas**.

- `src/components/talkx/useCampaignEditor.ts:992` — o passo 4 só libera com as três marcadas.
- `src/components/talkx/useCampaignEditor.ts:1059` — envia `p_confirmations: { consent, content, suppression }`.
- `supabase/migrations/20261009230002_n099_talkx_confirm_launch_launched_by.sql:117-126` — a RPC `confirm_talkx_campaign_launch` recusa se alguma das três não for `true` e grava `launch_confirmations = {"consent":true,"content":true,"suppression":true}`, `launch_confirmed_by` e `launch_confirmed_at`.
- Banco de produção: as colunas `launch_confirmations`, `launch_confirmed_by`, `launch_confirmed_at` existem em `talkx_campaigns`.

O que a auditoria de 12/10/2026 viu ("só confirm_consent gravado") foi corrigido depois, por N-099. Nada a fazer.

**Estado real**: ✅ ENTREGUE.

