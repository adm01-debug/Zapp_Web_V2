# X039 — Negócios ganhos do Bitrix24 → contact_purchases

- **Estado**: BLOQUEADO
- **Prioridade**: P1

- **CANCELADO em 2026-12-21** (Onda 1 do plano `docs/audits/PLANO_REMOCAO_BITRIX24_2026-11-28.md`, decisão D3b do dono): o Bitrix24 sai do ecossistema, então a etapa não é mais executada. O histórico abaixo fica como registro. A fonte de "venda fechada" para o ROI do Talk X passa a ser o webhook de conversão do `talkx-link` (chamado pelo sistema que fecha a venda).
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Negócios ganhos do Bitrix24 → contact_purchases.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: pull_won_deals somente leitura
- **Existe hoje** (evidência da auditoria): Nada (pull_won_deals, talkx_upsert_purchases_batch = 0)
- **Falta**: Implementar após decisão
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem venda ligada a contato: sem receita/ROI

## Dependências

N36 (funil do Bitrix24)

## Critério de aceite

- pull_won_deals somente leitura
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Atualização 21/12/2026 — substituto do Bitrix no Zapp (consumidor)

O "negócio ganho" do Bitrix24 (`pull_won_deals` → `contact_purchases`) é substituído pela venda
formalizada do Champions no barramento (`pedido.formalizado@1`, dono `Promo_Champions_V2.1`; regra K7: venda
fechada é sempre por e-mail). Migration `supabase/migrations/20261221120000_integ_pedido_formalizado_atribui_conversao_talkx.sql`:

- grava a venda como conversão `source = 'deal'`, `external_ref = 'pedido:<champions_pedido_id>'`, atribuída ao
  último envio ao contato dentro de `attribution_window_days` (30 dias) e respeitando `conversion_max_value`;
- trilha completa em `public.talkx_compra_evento`; desfecho ambíguo/sem valor/sem envio/acima do teto nunca
  inventa receita;
- a receita e o ROI por campanha (`talkx_campaign_revenue` / `useTalkXCampaignRevenue`) já somam
  `talkx_conversions`, então X041 segue valendo sem mudança de UI.

**Pendência do lado do produtor (Champions):** publicar `pedido.formalizado` e ativar o destino `zapp` em
`evento_destinos` (hoje inativo) — sem isso o evento não chega ao Zapp. Pelo mural de 21/12, o coordenador
assumiu os produtores de pedido do Champions (PR #1705 `champions.pedido.status`; #1706 guarda
`singu_empresa_id`/`singu_contato_id` no orçamento) e o Gifts passou a mandar `singu_contato_id` (PR #5626,
E102/E103). Sem `singu_contato_id`, o contato só é resolvido quando a empresa tem um único contato ligado.
