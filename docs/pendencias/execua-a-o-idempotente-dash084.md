# DASH-084 — Execução idempotente

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Execução idempotente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Chave por ocorrência (nada para scheduled_report_configs)
- **Prova de hoje**: A ressalva do documento caiu. Banco oficial: SELECT count(*) FROM pg_proc WHERE proname='claim_scheduled_report' → 1; as 4 colunas estão em information_schema.columns de scheduled_report_configs (occurrence_key, last_occurrence_key, claimed_at, claimed_until → 4). Cron vivo: cron.job jobid=40 'send-scheduled-report-trigger', schedule '*/2 * * * *', active=true, command SELECT public.trigger_due_scheduled_report_configs(). Edge: supabase/functions/send-scheduled-report/index.ts:272-305 faz o claim ANTES do envio (occurrenceKeyFor em :619 e rpc('claim_scheduled_report') em :273, resposta deduplicated:true) e está no supabase/deployment-manifest.json:2746-2760. Deploy confirmado: workflow deploy-functions.yml em main, run de 2026-12-02T12:10:34Z, conclusion=success, head_sha 34b71483 — exatamente o último commit que toca esse index.ts.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Chave por ocorrência
- **Existe hoje** (evidência da auditoria): Nada para scheduled_report_configs
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Envio duplicado quando existir

## Dependências

DASH-083

## Critério de aceite

- Chave por ocorrência
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (29/11/2026)

**Causa real encontrada.** `send-scheduled-report` só gravava `last_sent_at`/
`next_send_at` **depois** de enviar. Duas execuções simultâneas (cron
sobreposto, retry do gateway ou "Enviar agora" junto do cron) liam a mesma
config e mandavam o mesmo e-mail duas vezes — a segunda não tinha como saber que
a primeira já estava em curso.

**Banco** — `supabase/migrations/20261129172000_dash084_execucao_idempotente.sql`:

- `scheduled_report_configs` ganhou `occurrence_key`, `last_occurrence_key`,
  `claimed_at`, `claimed_until` (sem tabela nova: a chave só muda o estado da
  própria config).
- `claim_scheduled_report(p_config_id, p_occurrence_key, p_lease_seconds)` —
  `SECURITY DEFINER`, faz `SELECT ... FOR UPDATE` na config e devolve
  `claimed=true` só quando a ocorrência pode rodar. Recusa com motivo explícito:
  `already_sent` (ciclo concluído), `in_progress` (lease válido de outra
  execução), `inactive`, `not_found`. `anon` sem EXECUTE.
- Lease de 300 s: execução morta libera a ocorrência sozinha, sem travar o
  relatório para sempre.

**Edge** — `supabase/functions/send-scheduled-report/index.ts`:

- `occurrenceKeyFor(frequency, at)` gera `daily:AAAA-MM-DD`, `weekly:AAAA-Snn`
  (semana ISO-8601), `biweekly:AAAA-Snn`, `monthly:AAAA-MM`, `custom:<hora>`.
- O claim acontece **antes** de montar e enviar. `claimed=false` encerra o
  handler sem envio e responde `status:"duplicate"`, `deduplicated:true` +
  `reason` — 200 para "já enviado/em curso" (o cron não insiste) e 409 para
  inativa/inexistente.
- Ao concluir, o UPDATE grava `last_occurrence_key` e libera `claimed_until`.
- A tabela legada `scheduled_reports` continua no caminho anterior (não tem as
  colunas) — zero regressão.

**Validação real**

- Postgres 16 (docker): migration aplicada e reaplicada; 8 cenários de claim
  conferidos — 1ª reivindicação `true`, 2ª `in_progress`, ciclo concluído
  `already_sent`, ciclo seguinte `true`, inativa `inactive`, inexistente
  `not_found`, lease vencido volta a `true`; `anon` sem EXECUTE.
- `deno test supabase/functions/send-scheduled-report/index.test.ts` →
  **42/42** (7 novos: claim antes do envio, já enviado, em curso, inativa, erro
  no claim, legado sem claim, chave por frequência com virada de ano ISO).
- `bash scripts/db-audit/replay-local.sh` → **REPLAY=verde** (1152 ok, 0
  inesperadas).

**Conferido em produção (14/12/2026):** o `db push` ocorreu — `public.claim_scheduled_report` e
`public.trigger_due_scheduled_report_configs` estão em `pg_proc` — e a Edge `send-scheduled-report`
está entre as 98 funções ativas do projeto. As duas pendências de infra deste card eram falsas.

**Pendência de DDL (dono, PR separada)** — `trigger_due_scheduled_report_configs()`
só elege configs com `consecutive_failures = 0`. Com o registro da tentativa
corrigido na edge (a função viva não tem `p_rejected`; a edge agora envia
`p_total`), uma config que falhou deixa de ser reeleita pelo cron até um envio
manual bem-sucedido ("Enviar agora") zerar as falhas. A edge **não** chama
`release_scheduled_report_claim` após falha: devolver o lease junto com a falha
registrada fazia o cron reenviar a cada 2 min. "Liberar ciclo" é ação manual do
admin, só enquanto o lease (`claimed_until`) ainda vale. Trocar o filtro por
`consecutive_failures = 0 OR next_send_at <= now()` (retomada após o backoff) é
DDL: não foi feito aqui.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> **Não verificado**: migration ainda não aplicada em produção (`db push`
<!-- origem 3844 --> pendente) e a Edge não deployada.
