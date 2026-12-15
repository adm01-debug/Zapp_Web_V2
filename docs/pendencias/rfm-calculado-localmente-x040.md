# X040 — RFM calculado localmente

- **Estado**: IMPLEMENTADO (função e colunas conferidas em produção em 14/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

RFM calculado localmente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkx_recompute_purchase_metrics
- **Existe hoje** (evidência da auditoria): RFM legado; filtro RFM desabilitado em src/components/talkx/TalkXAudienceFilters.tsx:53-57
- **Falta**: Função + job
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Veredicto (05/12/2026) — implementado, aguardando promoção

**Causa da perda:** a migration `20261103201500_remove_pagamentos_e_special_agent` dropou
`public.talkx_recompute_purchase_metrics(integer)` junto com o módulo de pagamentos, com a
justificativa "0 chamadores". O critério servia para pagamentos, mas levou junto a ÚNICA
implementação do X040, que seguia viva no repositório e no painel.

**Efeito medido em produção (tnnnlkbymytvtqngbbqh, 05/12/2026) antes da correção:**

- `/rpc/talkx_recompute_purchase_metrics` = **AUSENTE** no schema PostgREST;
- `talkx_data_jobs` com a linha `recompute_purchase_metrics` (1440 min, `enabled = true`)
  exibida no painel "Jobs de dados" do Talk X em estado **"nunca executou"**
  (`src/components/talkx/tracking/talkxDataJobs.ts`, `useTalkXDataJobs.ts`);
- `talkx_contact_attributes` com 1.000+ linhas e **todas** as colunas `rfm_*`,
  `last_purchase_at`, `orders_count`, `total_spent` e `avg_ticket` em `NULL`/`0`.

**O que foi entregue:** `supabase/migrations/20261205120000_x040_rfm_restore_from_conversions.sql`
— restaura a função com a fonte trocada para `talkx_conversions → talkx_recipients.contact_id`
(a fonte original, `contact_purchases`, foi dropada na mesma migration; ressuscitá-la seria
regredir o módulo de pagamentos que o dono mandou remover). Faixas R/F/M em
`talkx_settings.rfm_bands`, modo quintil acima do limite configurável, segmento por tabela de
decisão (Campeões, Leais, Novos, Em potencial, Em risco, Hibernando, Perdidos), recência em
`America/Sao_Paulo`, idempotente e paginado por `p_limit`, `EXECUTE` só para `service_role`.

**Verificação (Postgres 16 descartável, dados sintéticos):** migration aplica limpa;
cálculo correto (Leais / Hibernando / Novos); segunda execução devolve 0 (idempotente);
novo comprador entra; compras apagadas zeram a linha; valor negativo e conversão sem valor
não contam; `p_limit` pagina sem fome nem duplicata (500×4 + 1 = 2001 em 2.001 linhas, sexta
chamada 0); faixas inválidas caem no default embutido; `anon`/`authenticated` sem EXECUTE,
`service_role` com. **Conferido em produção (14/12/2026):** `public.talkx_recompute_purchase_metrics(p_limit integer)`
existe, e o corpo da função em `pg_proc` é o desta migration (lê `talkx_conversions`), não o da
versão antiga. As colunas que ela escreve estão em `talkx_contact_attributes`:
`rfm_recency_days`, `rfm_frequency`, `rfm_monetary`, `rfm_segment`, `avg_ticket`, `last_purchase_at`,
`purchases_synced_at`. Nada a promover — a pendência de fila de banco deste card era falsa.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Segmentação por valor/recência indisponível

## Dependências

X037, X039

## Critério de aceite

- talkx_recompute_purchase_metrics
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (PR aberta ao dono — migration pendente de merge)
<!-- origem 3844 --> `service_role` com. **NÃO VERIFICADO em produção** — a migration depende de merge + aplicação.
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (PR aberta ao dono — migration pendente de merge)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
