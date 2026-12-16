# X073 — Lidas/conversões/receita no talkx_overview_stats

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (05/12/2026) — PR #3632.
  - Banco: `supabase/migrations/20261205230000_x073_overview_lidas_receita.sql` recria
    `talkx_overview_stats` (mesma assinatura, SECURITY INVOKER) e cada bloco de `current`/`previous`
    passa a trazer `read` (carimbos `talkx_recipients.read_at`), `read_rate_pct`, `conversions`
    (contatos distintos com `talkx_conversions.occurred_at` no período), `revenue` (soma de
    `talkx_conversions.value`) e `segment_conversion_rate_pct`. A série `daily` ganha `read` e
    `conversions` por dia, com zero-fill. Chave do contato da conversão = contato do destinatário;
    sem destinatário, `campanha:ext:<external_ref>` — a mesma nos totais e na série.
  - Front: `src/components/talkx/TalkXAnalytics.tsx` — o degrau "Conversões" do funil (X186) deixa de
    ser `null` fixo e usa `current.conversions`; se a RPC não trouxer o campo (banco sem a migration),
    continua "sem dados ainda", nunca zero fabricado. `TalkXAnalyticsDay` declara `read`/`conversions`.
    Receita no KPI e no comparativo de períodos já lia `revenue` e passa a receber o valor.
  - Teste: `scripts/db-audit/x073-overview-lidas-receita.test.sh` (7 blocos verdes: idempotência,
    números do período atual, período anterior, série diária com dia vazio, campos da X072 intactos,
    conversão fora do período fora da conta, filtro de `audience_source` recortando conversões).
    Rodado no `db-guard.yml` (step "Conferir lidas/conversoes/receita na visao geral (X073)").
  - Front verificado: `npx vitest run src/components/talkx` → 188 arquivos / 1641 testes verdes;
    novo caso em `TalkXAnalytics.kpis.test.tsx` cobre "Conversões: sem dados ainda" × valor real.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Lidas/conversões/receita no talkx_overview_stats.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Estender a RPC
- **Existe hoje** (evidência da auditoria): RPC X072 sem esses campos
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

KPIs sem conversão/receita

## Dependências

X041

## Critério de aceite

- Estender a RPC
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (05/12/2026) — PR #3632.
