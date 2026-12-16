# IA-049 — Registro de consumo nunca perdido

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Registro de consumo nunca perdido.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

A auditoria de 12/10/2026 dizia que as tabelas do outbox não existiam. Conferência contra o
repositório atual mostra que **três das quatro lacunas foram fechadas** depois daquele retrato:

| Lacuna da auditoria | Situação hoje | Evidência |
| --- | --- | --- |
| DDL de `ai_usage_outbox` | existe | `supabase/migrations/20261008210159_ia_usage_outbox_duravel.sql:27` |
| DDL de `outbox_events` | existe | `supabase/migrations/20261009012702_ia_outbox_stats_hmac.sql:38` |
| Cron reprocessador | existe | `supabase/migrations/20261103223000_ai_usage_outbox_drain_cron.sql:64` (job `ai-usage-outbox-drain`) |
| `reprocessarLogEssencial` sem chamador | **tem chamador** | `supabase/functions/ai-usage-outbox-drain/index.ts:130` |
| `AI_OUTBOX_HMAC_SECRET` | **faltava na automação** | criado à mão no Vault por cada ambiente |

## Lacuna real fechada agora

`_shared/ai-usage.ts` (`SEGREDO_DA_OUTBOX_DE_IA`, `gravarEstatisticaNaoConfirmada`) é
**fail-closed**: sem o segredo no Vault, nenhum evento `ia.stats` é assinado nem gravado em
`outbox_events`. Como o segredo só existia por criação manual, um ambiente novo (ou restaurado)
perdia silenciosamente **todo** o consumo de IA — exatamente o sintoma que este item deve impedir.

`supabase/migrations/20261205192000_ia049_outbox_consumo_ia.sql`:

- semeia `AI_OUTBOX_HMAC_SECRET` em `vault.secrets` com 32 bytes de `gen_random_bytes`, **só se
  ausente** (idempotente, não rotaciona segredo em uso);
- guarda de presença para `vault.secrets` / `vault.create_secret` (replay descartável e
  ambientes sem Vault não quebram);
- documenta no cabeçalho que o mesmo valor precisa ser gravado como secret das Edge Functions
  (o runtime lê do `Deno.env`, não do Vault) e o rollback.

## Verificação

- `bash scripts/db-audit/replay-local.sh` → **REPLAY=verde**, 1185 ok / 25 falhas esperadas
  (0 inesperadas) de 1210 migrations, incluindo `20261205192000`.
- `supabase/functions/_shared/ai-usage.test.ts` — cobre o caminho fail-closed do segredo.

## Pendência fora do código (dono)

Gravar o valor de `AI_OUTBOX_HMAC_SECRET` também como secret das Edge Functions — o código da
migration não alcança o `Deno.env`.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
