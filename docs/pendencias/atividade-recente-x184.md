# X184 — Atividade recente

- **Estado**: ENTREGUE (reverificado em 14/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

Atividade recente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Eventos de entidade
- **Existe hoje** (evidência da auditoria): useTalkXSuppressionActivity (useTalkXSuppression.ts:300)
- **Falta**: Trigger X071
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X071

## Critério de aceite

- Eventos de entidade
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 14/12/2026

A dependencia declarada ("Trigger X071") esta implementada: `trilha-da-supressa-o-e-fim-do-delete-fa-sico-x071.md`
esta IMPLEMENTADO desde 01/12/2026 (PR #3513) e e justamente a trilha de supressao que alimenta
os eventos.

- Hook: `src/hooks/talkx/useTalkXSuppression.ts` `useTalkXSuppressionActivity` (citado no card) segue
  sendo a fonte.
- UI ligada: `src/components/talkx/TalkXSuppression.tsx:352` consome a atividade
  (`useTalkXSuppressionActivity({ limit: ACTIVITY_RAIL_LIMIT })`) e `:30` importa os tipos de evento
  `SUPPRESSION_ACTIVITY_EVENT_TYPES`.
- Banco: RPCs de leitura em `supabase/migrations/20261009071216_talkx_suppression_read_rpcs.sql` e
  motivos/hardening em `20261108100000_talkx_suppression_reasons.sql` +
  `20261112172000_talkx_suppression_reasons_hardening.sql`.

Nenhuma linha alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
