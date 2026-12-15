# X065 — A/B completo com vencedor

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

A/B completo com vencedor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Migration + cálculo
- **Prova de hoje**: Migration aplicada no banco oficial tnnnlkbymytvtqngbbqh: SELECT em information_schema/pg_proc devolve as colunas talkx_campaigns.ab_enabled, ab_metric, ab_min_sample, ab_winner_variant_id e as funcoes public.decide_talkx_ab_winner e public.set_talkx_campaign_ab (arquivos: supabase/migrations/20261118190000_talkx_x065_ab_campanha.sql:39-54,250 e 20261119010000_talkx_set_campaign_ab.sql:43-108). Calculo no servidor: decide_talkx_ab_winner grava ab_winner_variant_id (20261118190000:225,250). Ligado ponta a ponta: src/hooks/integrations/useTalkXAbStats.ts:64,149 chama a RPC; src/components/talkx/TalkXCampaignRunning.tsx:31 importa TalkXAbTestResults e :623-634 o renderiza com metric/minSample/winnerVariantId/onDecidir; a tela e montada em src/components/talkx/TalkXView.tsx:55,574. Pesos = 100 validados na UI: src/components/talkx/TalkXTemplateEditor.tsx:439 ("Peso total: N% ⚠ deve ser 100%") sobre talkx_template_variants.weight (coluna confirmada no banco). Testes: src/components/talkx/__tests__/TalkXAbTestResults.test.tsx:30 ("X065") e TalkXWizardDelivery.ab.test.tsx:114.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Pesos = 100, métrica, vencedor
- **Existe hoje** (evidência da auditoria): Variantes legadas; ab_winner_variant_id/ab_metric = 0
- **Falta**: Migration + cálculo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Teste A/B não decide vencedor

## Dependências

X027

## Critério de aceite

- Pesos = 100, métrica, vencedor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
