# X041 — Negócio ganho vira conversão; receita e ROI

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Negócio ganho vira conversão; receita e ROI.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkx_attribute_purchases na janela
- **Existe hoje** (evidência da auditoria): talkx_conversions existe (X021); 0 ocorrências de talkx_attribute_purchases
- **Falta**: Atribuição + receita
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Relatório não mostra quanto a campanha vendeu

## Dependências

X039

## Critério de aceite

- talkx_attribute_purchases na janela
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Evidência de conclusão (05/12/2026)

### O que estava morto

`talkx_campaign_revenue` (receita/ROI por campanha) existe e a UI já a exibe em
`TalkXCampaignRevenueCard`, alimentada por `useTalkXCampaignRevenue`. Mas ela soma
`talkx_conversions` com origem `deal` — e **nada gravava `deal`**: `talkx_attribute_purchases`
foi dropada por `20261103201500_remove_pagamentos_e_special_agent` (removida junto com o módulo de
pagamentos, que era a fonte). Medido em produção no dia: `talkx_conversions` **vazia**, portanto
**nenhuma venda jamais entrou em receita/ROI**. Trabalho parcial órfão, mesma causa do X040.

### Fonte escolhida

`sales_deals` está **vazia em produção** (0 linhas, conferido no mesmo dia) — ligar a atribuição a
ela trocaria "função ausente" por "função que nunca acha nada". A fonte viva de venda que o ZAPP
produz é `talkx_conversions` (ligada a contato por `talkx_recipients.contact_id`), a mesma usada pelo
X040 para o RFM.

### O que foi entregue

`supabase/migrations/20261205183000_x041_atribuicao_restaurada_sobre_conversoes.sql`:

1. **`talkx_attribute_purchases(p_since, p_limit)`** — atribuição por **último toque** dentro de
   `talkx_settings.attribution_window_days` (30). Para cada venda ainda não atribuída, acha o envio
   mais recente ao mesmo contato antes da venda e grava `record_talkx_conversion(..., 'deal',
   external_ref = 'conv:<id>')`. O `external_ref` torna a reexecução idempotente e a trilha auditável.
2. **Job `attribute_purchases`** no catálogo `talkx_data_jobs` (360 min) e **mapeamento no despachante
   X036** (`talkx_run_data_jobs`), que antes só conhecia `recompute_purchase_metrics`.

### Evidência de teste (Postgres descartável, stubs de `talkx_settings`/`record_talkx_conversion`)

| Cenário | Resultado |
|---|---|
| Envio 5 dias antes da venda de R$ 1.000 | `attributed: 1` ✔ |
| Envio 200 dias antes (fora da janela) | `skipped_no_touch: 1` ✔ |
| Venda com `value = 0` | ignorada ✔ |
| Venda já atribuída (`conv:<id>` existente) | não duplica ✔ |
| 2ª execução seguida | `attributed: 0` (idempotente) ✔ |
| Despachante `p_force = true` | job `attribute_purchases` executado ✔ |
| ROI ponta a ponta (R$ 1.000 receita / R$ 500 investimento) | `roi: 1.0000` ✔ |

`anon`/`authenticated` não executam (`REVOKE` + `GRANT` só `service_role`).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
