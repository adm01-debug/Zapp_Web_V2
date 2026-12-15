# X103 — RPC da biblioteca + histórico diário

- **Estado**: ✅ ENTREGUE
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

RPC da biblioteca + histórico diário.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem diária
- **Existe hoje** (evidência da auditoria): talkx_segment_count_history = 0
- **Falta**: Tabela + cron
- **Verificação byte-a-byte**: conferida em 07/12/2026 — `grep -rn talkx_segment_count_history` não achava nada no repo; `20261009063248_talkx_segment_library_stats.sql:53` declara a contagem diária fora de escopo de propósito ("não cria talkx_segment_usage nem a coluna estimated_at"). A auditoria estava certa: a tabela não existia.

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

- A contagem do dia é a mesma que a tela mostra ao clicar em "Contar público": passa por `talkx_audience_query`, que exige `auth.uid()` e respeita `is_contact_visible_to_user` (admin/supervisor veem a base inteira). No cron não há usuário — a rotina publica as claims de um admin/supervisor real na própria transação, então mede como admin (número do sistema, comparável dia a dia) e nunca como agente de carteira reduzida.
- Consentimento é respeitado: a rotina usa `p_respect_suppression = true`, igual à tela. Quem revogou não entra na série.
- Sem nenhum admin/supervisor no banco, a rotina devolve 0 e **não grava ponto** — série zerada seria mentira, não ausência de dado.
- Um ponto por segmento por dia (`unique (segment_id, counted_on)`); remedir o mesmo dia atualiza (a revisão do segmento muda o público, o dia continua o mesmo).

## Raio de impacto

Sem tendência do segmento

## Dependências

X101 (a rotina só mede segmento no ar: `archived_at is null` e `status = 'active'`, que o ciclo de vida de X101 introduziu)

## Critério de aceite

- Contagem diária ✓
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5) ✓

## Entregue em 07/12/2026

| Peça | Onde | O que faz |
|---|---|---|
| Migration | `supabase/migrations/20261208120000_x103_historico_contagem_segmento.sql` | tabela `talkx_segment_count_history` + índice `(segment_id, counted_on desc)` + RLS + ACL; `talkx_snapshot_segment_counts(lookback)`; `talkx_segment_count_history(segment_id, days)`; backfill do dia e job `talkx-segment-counts-daily` (`37 7 * * *` UTC = 04:37 BRT) |
| Rotina | idem, `talkx_snapshot_segment_counts` | itera os segmentos no ar, conta com `talkx_audience_query`, grava `on conflict (segment_id, counted_on) do update`; `exception when others` + `raise warning` não derruba os outros segmentos |
| Cron | idem, bloco `DO $$` tolerante | agenda só se `cron.job` existir (banco sem `pg_cron` não quebra a migration) |
| Leitura | idem, `talkx_segment_count_history` | exige admin/supervisor (`talkx_segment_role_required`), valida id, janela 2..365, devolve `{points, first, last, delta, window_days}` |
| Hook | `src/hooks/integrations/useTalkXSegmentCountHistory.ts` | `useSegmentCountTrend` (30 dias, `staleTime` 5 min, parse defensivo) |
| UI | `src/components/talkx/segments/SegmentCountTrendBlock.tsx` + `TalkXSegments.tsx` (rail) | mini-barras por dia, número de hoje, variação da janela, estados carregando/erro/vazio |
| Testes | `scripts/db-audit/talkx-segment-count-history.test.mjs` (10/10) · `src/components/talkx/__tests__/SegmentCountTrendBlock.test.tsx` (5/5) | contrato em Postgres descartável com o `talkx_audience_query` real; bloco de UI |

Verificação: `node --test scripts/db-audit/talkx-segment-count-history.test.mjs` → 10/10; `npx vitest run src/components/talkx src/hooks/integrations` → 286 arquivos / 2508 testes verdes; `npx tsc --noEmit` → 0 erros.

**Promoção a produção**: a migration está na PR #3713 e não foi aplicada em produção (DDL em produção = regra 8, aguarda autorização do dono).

## Aplicado em produção (12/12/2026)

`20261209031400_talkx_segment_library_history_cron.sql` estava mergeada e **não aplicada** (drift).
Aplicada via MCP: cron `talkx-segment-library-history-daily` (diário 07:47 UTC, 10 min depois de
`talkx-segment-counts-daily`). O retrato diário de `talkx_segment_library_history` deixou de ficar
parado em 23/10/2026. Primeiro run à 07:47 UTC de 13/12.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
## Aplicado em produção (12/12/2026)
`20261209031400_talkx_segment_library_history_cron.sql` estava mergeada e **não aplicada** (drift).
Aplicada via MCP: cron `talkx-segment-library-history-daily` (diário 07:47 UTC, 10 min depois de
`talkx-segment-counts-daily`). O retrato diário de `talkx_segment_library_history` deixou de ficar
parado em 23/10/2026. Primeiro run à 07:47 UTC de 13/12.
