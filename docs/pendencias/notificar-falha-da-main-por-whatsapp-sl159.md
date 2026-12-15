# SL-159 — Notificar falha da main por WhatsApp

- **Estado**: BLOQUEADO (12/12/2026 — infra/segredo, regra 8)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área

## Descrição e origem

Notificar falha da main por WhatsApp.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: N8N + Evolution
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

dono

## Critério de aceite

- N8N + Evolution
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Existe `.github/workflows/notifica-falha-main.yml`, mas ele **só abre/comenta issue** com o label `falha-main`; não há passo de WhatsApp.

Não há nenhum secret de WhatsApp/N8N/Evolution nos workflows (os secrets em uso são `SUPABASE_ACCESS_TOKEN`, `DESTINO_URL`, `CRON_SECRET`, `SETTINGS_GUARD_TOKEN`, `VERCEL_READONLY_TOKEN`, `TYPES_SYNC_PR_TOKEN`, `SUPABASE_DB_URL`, `PREVIEW_EGRESS_*`, `EXTERNAL_SUPABASE_*`).

**Falta**: webhook de WhatsApp (N8N/Evolution) e o secret correspondente. Mexer em workflow + segredo é regra 8 — PR aberta e dono chamado, sem merge automático.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: BLOQUEADO (12/12/2026 — infra/segredo, regra 8)
## Reverificação 12/12/2026
Existe `.github/workflows/notifica-falha-main.yml`, mas ele **só abre/comenta issue** com o label `falha-main`; não há passo de WhatsApp.
Não há nenhum secret de WhatsApp/N8N/Evolution nos workflows (os secrets em uso são `SUPABASE_ACCESS_TOKEN`, `DESTINO_URL`, `CRON_SECRET`, `SETTINGS_GUARD_TOKEN`, `VERCEL_READONLY_TOKEN`, `TYPES_SYNC_PR_TOKEN`, `SUPABASE_DB_URL`, `PREVIEW_EGRESS_*`, `EXTERNAL_SUPABASE_*`).
**Falta**: webhook de WhatsApp (N8N/Evolution) e o secret correspondente. Mexer em workflow + segredo é regra 8 — PR aberta e dono chamado, sem merge automático.
