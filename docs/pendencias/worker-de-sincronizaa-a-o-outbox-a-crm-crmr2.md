# CRM-R2 — Worker de sincronização (outbox → CRM)

- **Estado**: ENTREGUE — IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.6 CRM externo (Singu) — integração, sincronização e segurança

## Descrição e origem

Worker de sincronização (outbox → CRM).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.6 CRM externo (Singu) — integração, sincronização e segurança).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Fase 2 do runbook: lote manual, depois CRM_SYNC_WORKER_ENABLED=true
- **Existe hoje** (evidência da auditoria): Outbox 20260908180000; crm-sync-worker.yml:14-15 com cron comentado, só workflow_dispatch
- **Falta**: Lote 1 manual + ligar variável
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendimentos encerrados não chegam ao CRM (relationship_score/RFM não evoluem)

## Dependências

Joaquim + secrets EXTERNAL_

## Critério de aceite

- Fase 2 do runbook: lote manual, depois CRM_SYNC_WORKER_ENABLED=true
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — causa raiz encontrada, fila estava parada

**Medido em produção:** `feature_flags['crm.integration'] = true`, `crm_sync_outbox` com
**474 pending / 6 failed / 1 dead_letter**, e `crm_sync_outbox_cron_enabled() = **FALSE**`.

**Causa.** A migration `20261016011302_crm_sync_outbox_cron.sql` (HZ5-25) agenda os jobs
`crm-sync-outbox` (2 min) e `crm-sync-outbox-cleanup` (diário), mas o próprio comentário dela
diz que os dois segredos são criados **manualmente** no Vault — `crm_sync_outbox_url` e
`crm_sync_outbox_cron_secret`. Esse passo manual não aconteceu. Sem eles
`crm_sync_outbox_cron_enabled()` é FALSE e `trigger_crm_sync_outbox()` faz `RETURN 0` na primeira
linha: nenhum item sai da fila, nada é apagado. É o "Lote 1 manual + ligar variável" que o estado
conferido listava como pendente.

**Entregue.** `supabase/migrations/20261205140000_crm_outbox_semear_segredos.sql`:
- semeia `crm_sync_outbox_url` com a URL da Edge `crm-integration` (confirmada como alvo do job);
- semeia `crm_sync_outbox_cron_secret` com 32 bytes aleatórios, apenas se ausente;
- não toca na agenda (os jobs já existem), então o gate passa a TRUE no próximo tick.

**Verificado** (Postgres 16 descartável, `crmchk`, com `vault` simulado): 1ª execução cria os
2 segredos com os valores esperados; 2ª execução mantém `total=2` (idempotente).

**Ação do dono (uma vez).** O valor de `crm_sync_outbox_cron_secret` tem de ser igual ao
`CRON_SECRET` da Edge `crm-integration` (é o que `index.ts:451` compara). Sem isso o job leva 401
e os 474 itens continuam na fila — nada é perdido, o claim só marca `em_processamento` com lease
de 5 min.

**NÃO VERIFICADO.** Migration ainda não aplicada em produção (regra 8 — DDL).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
<!-- origem 4080 --> - **Estado**: IMPLEMENTADO (DDL e cron do outbox conferidos em produção em 14/12/2026)
<!-- origem 4080 --> **Conferido em produção (14/12/2026):** `public.crm_sync_outbox_cron_enabled`, `public.trigger_crm_sync_outbox`
<!-- origem 4080 --> e o job `crm-sync-outbox` do `cron.job` estão ativos. A DDL da regra 8 já foi aplicada; a pendência
<!-- origem 4080 --> de migration deste card era falsa.
