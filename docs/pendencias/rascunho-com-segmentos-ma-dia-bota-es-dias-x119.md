# X119 — Rascunho com segmentos, mídia, botões, dias

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Rascunho com segmentos, mídia, botões, dias.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Campos novos na RPC
- **Existe hoje** (evidência da auditoria): save_talkx_campaign_draft (20261003232707…:780-1116) sem segment_ids/interactive/dias
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (verificado no código e no banco local)

- **segmentos** — ja vinham do X057b: `supabase/migrations/20261009032420_x057b_rpc_segmentos.sql:594` grava a lista ordenada em `talkx_campaign_segments`.
- **dias** — `recurrence_weekdays` existe desde `20261006232024_talkx_campaign_recurrence.sql:37` e a tela usa em `TalkXCampaignScheduled.tsx:243,381`.
- **botoes/enquete** — `supabase/migrations/20261129190000_x119_x130_campanha_interativa.sql`: coluna `interactive`, CHECK `talkx_campaigns_interactive_valid`, `talkx_validate_interactive` e `talkx_interactive_reserve_text`.
- **rascunho** — `supabase/migrations/20261129190100_x119_rpc_rascunho_interativo.sql`: `save_talkx_campaign_draft` grava `interactive`, compara no replay (cliente antigo nao vira conflito 40001) e preserva o campo quando o cliente nao o envia.
- **envio** — RPC `talkx_campaign_send_payload(uuid, uuid)` devolve `{interactive, reserve_text, has_cta}`.
- **UI** — `src/components/talkx/useCampaignEditor.ts` (estado, payload, autosave, trava do passo 2) e `TalkXCampaignWizard.tsx` (`StepMessage`).

**Verificacao real**: Postgres 16 — rascunho com botoes criado (revision 1), replay igual `creation_replayed = t`, replay divergente `40001`, update sem o campo preserva, update com `{}` limpa; CHECK barra 4 botoes direto na tabela (`23514`). `replay-local.sh`: REPLAY=verde (1182 migrations).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bloqueia X127/X129/X130

## Dependências

X057, X061, X063

## Critério de aceite

- Campos novos na RPC
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
