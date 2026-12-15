# X097 — Aba Variações A/B

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Aba Variações A/B.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lado a lado, vencedora
- **Existe hoje** (evidência da auditoria): Edição legada
- **Falta**: Resultado/vencedora
- **Fechamento (13/12/2026)**: o resultado por variante e a escolha da vencedora JA existem: `src/components/talkx/tracking/TalkXAbTestResults.tsx` (taxa por variante, menor amostra exigida, aviso de amostra insuficiente e acao “Decidir vencedora” via `decide_talkx_ab_winner`), ligado em `src/components/talkx/TalkXCampaignRunning.tsx:619` e `src/components/talkx/tracking/TalkXPausedAnalyticsTab.tsx:63`; a edicao lado a lado das variantes esta em `src/components/talkx/TalkXTemplateEditor.tsx` (variantes em lote) e as tabelas/RPCs vieram nas migrations X065 `20261118190000_talkx_x065_ab_campanha.sql` e `20261119010000_talkx_set_campaign_ab.sql`. Cobertura: `src/components/talkx/__tests__/TalkXAbTestResults.test.tsx`, `TalkXTemplateEditor.variantsBatch.test.tsx` e `TalkXWizardDelivery.ab.test.tsx`. Nada a implementar.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X065

## Critério de aceite

- Lado a lado, vencedora
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: IMPLEMENTADO
- **Fechamento (13/12/2026)**: o resultado por variante e a escolha da vencedora JA existem: `src/components/talkx/tracking/TalkXAbTestResults.tsx` (taxa por variante, menor amostra exigida, aviso de amostra insuficiente e acao “Decidir vencedora” via `decide_talkx_ab_winner`), ligado em `src/components/talkx/TalkXCampaignRunning.tsx:619` e `src/components/talkx/tracking/TalkXPausedAnalyticsTab.tsx:63`; a edicao lado a lado das variantes esta em `src/components/talkx/TalkXTemplateEditor.tsx` (variantes em lote) e as tabelas/RPCs vieram nas migrations X065 `20261118190000_talkx_x065_ab_campanha.sql` e `20261119010000_talkx_set_campaign_ab.sql`. Cobertura: `src/components/talkx/__tests__/TalkXAbTestResults.test.tsx`, `TalkXTemplateEditor.variantsBatch.test.tsx` e `TalkXWizardDelivery.ab.test.tsx`. Nada a implementar.
