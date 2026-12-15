# X038 — Atualizar projeção pelo CRM 360 em lotes

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO no código (09/12/2026) — os jobs rodam por cron via `talkx-data-jobs`; o defeito de paginação por empate de `linked_at` (a página seguinte descartava os vínculos empatados do `linkBatch`) foi corrigido com cursor composto `(linked_at, zapp_contact_id)`. **Verificação em produção pendente**: deploy da edge pós-correção e projeção alimentada sem confirmação; a action `attributesBatch` segue sem chamador no front.
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Atualizar projeção pelo CRM 360 em lotes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Nunca executou em produção (02/12/2026) — defasado, ver a seção seguinte

O item foi marcado IMPLEMENTADO em 29/11/2026. A ação `attributesBatch` da edge
`crm-integration` está escrita por inteiro e correta, mas **nunca rodou**: das 4.353 linhas de
`talkx_contact_attributes`, **0** têm `crm_synced_at`, e `relationship_stage`, `lead_source`
e `crm_sentiment` estão nulos em 100% delas. O job `sync_contact_attributes` está
`enabled=true` e **nunca começou**.

Esta conclusão passou por refutação adversarial de 3 lentes independentes (02/12/2026):
**0 de 3 conseguiram refutar**.

### Prova em produção (02/12/2026, projeto oficial `tnnnlkbymytvtqngbbqh`, só SELECT)

```sql
SELECT count(*) total, count(purchases_synced_at) com_purchases_sync,
       count(orders_count) com_orders, count(rfm_segment) com_rfm,
       count(crm_synced_at) com_crm_sync, count(relationship_stage) com_stage,
       count(lead_source) com_lead_source
FROM talkx_contact_attributes;
-- total=4353  com_purchases_sync=0  com_orders=4353  com_rfm=0
-- com_crm_sync=0  com_stage=0  com_lead_source=0

SELECT orders_count, total_spent, count(*) FROM talkx_contact_attributes GROUP BY 1,2;
-- 4353 linhas com orders_count=0 e total_spent=0.00  (os DEFAULTS, nunca calculados)

SELECT job, enabled, last_started_at, last_finished_at FROM talkx_data_jobs;
-- recompute_purchase_metrics  enabled=true  last_started_at=NULL  last_finished_at=NULL
-- sync_contact_attributes     enabled=true  last_started_at=NULL  last_finished_at=NULL

SELECT count(*) FROM cron.job
WHERE command ILIKE '%contact_attributes%' OR command ILIKE '%talkx_data_jobs%';
-- 0
```

### O que mudou até 09/12/2026 (verificado no banco oficial, só SELECT)

O texto de 02/12 abaixo fica como registro, mas **já não descreve o banco**. Estado conferido em
09/12/2026, projeto `tnnnlkbymytvtqngbbqh`:

```sql
SELECT jobname, schedule FROM cron.job WHERE command ILIKE '%talkx%';
-- talkx-data-jobs-15min       '8,23,38,53 * * * *'  -> talkx_run_data_jobs(false)
-- talkx-data-jobs-sync-attrs  '*/15 * * * *'        -> talkx_run_data_job_sync_contact_attributes()
-- talkx-scheduler-1min, talkx-segment-counts-daily, lgpd-purge-talkx-dados

SELECT job, enabled, interval_minutes, last_started_at FROM talkx_data_jobs;
-- recompute_purchase_metrics  enabled=false  1440  NULL
-- attribute_purchases         enabled=true    360  2026-12-08T21:38Z
-- sync_contact_attributes     enabled=true    360  2026-12-08T23:37Z

SELECT status, last_error_code, count(*) FROM crm_sync_outbox GROUP BY 1,2;
-- dead_letter  CRM_CONTACT_NOT_FOUND  479
-- dead_letter  CRM_NOT_SYNCED           1
-- succeeded    (null)                   1   -> interação 9b7748fa..., 07/12 12:49Z

SELECT count(*) FROM crm_contact_links;                -- 1
SELECT count(*), count(crm_synced_at) FROM talkx_contact_attributes;  -- 4531 / 0
SELECT count(*), count(sent_at) FROM talkx_recipients; -- 8175 / 0
SELECT count(*) FROM talkx_conversions;                -- 0
```

Correções ao diagnóstico de 02/12:

1. **"Nada agenda" não vale mais.** Três `cron.job` leem `talkx_data_jobs` e chamam as rotinas.
   `last_started_at` de `sync_contact_attributes` é 08/12 23:37Z — o job **já começou**.
2. **O outbox drenou.** `crm_sync_outbox_cron_enabled()` = **true** e a fila está **vazia** (0
   `pending`): 480 terminais, 479 delas `CRM_CONTACT_NOT_FOUND` (o telefone do contato do Zapp não
   existe no CRM 360) e 1 `CRM_NOT_SYNCED`. O único sucesso criou o vínculo de 07/12 — nenhuma
   interação em lote foi despejada no CRM de terceiros, como o portão de 02/12 previa.
3. **`sync_contact_attributes` rodava e não gravava** por bug na edge `talkx-data-jobs`: filtrava
   `crm_contact_links.created_at`, coluna que não existe (ela é `linked_at`) → `CRM_ATTR_LINKS:42703`.
   Corrigido na PR #3747, com teste de paginação (`gte` antes de `limit`). O vínculo de 07/12 é
   exatamente o que a varredura passa a alcançar.
4. **`recompute_purchase_metrics` continua desligado — e está correto.** `talkx_conversions` tem
   **0 linhas** e nenhum dos 8.175 `talkx_recipients` tem `sent_at`: não existe compra para agregar.
   Ligar esse job só faria 4.531 `UPDATE` de reset por ciclo. O RFM continua bloqueado no X039.

Ou seja: o elo que arrebenta hoje não é mais "nada roda", é **`crm_contact_links` com 1 linha**,
porque 479 de 480 contatos encerrados não têm cadastro correspondente no CRM externo. A ordem para
destravar (abaixo) não muda — só o item 1, cujos segredos do Vault já existem.

### As 4 pontas soltas (nenhuma é opinião — todas verificáveis)

1. **Nada agenda.** `talkx_data_jobs` tem as 2 linhas (`enabled=true`), mas nenhuma função,
   trigger ou `cron.job` do banco lê essa tabela. Os dois jobs nunca começaram.
2. **Nada escreve pela edge.** `crm-integration/index.ts:842-882` implementa `attributesBatch`
   por inteiro e correto (lê `crm_contact_links`, busca no CRM externo, chama
   `talkx_apply_contact_attributes_batch`), mas **não tem chamador**: `grep attributesBatch`
   em `src/`, `e2e/`, `api/`, `server/` e `scripts/` acha só a definição, e a ação nem está no
   union `CRMIntegrationAction` (`src/lib/crmIntegration.ts:3`) — chamá-la do front hoje não
   compila.
3. **Nada lê a projeção.** A RPC de leitura `talkx_contact_attributes_batch(uuid[])` existe no
   banco e tem **zero chamadores** no repositório. Os selos de RFM que aparecem na UI
   (`CRMContactCard.tsx:73`, `CRMFiltersPanel.tsx:48`) vêm do CRM externo
   (`pgxfvjmuubtbowutlide`, leitura), não desta projeção.
4. **Acionador previsto é a UI, não um cron.** `crm-integration/index.ts:845` devolve **400**
   para `isServiceRequest || isCronRequest` e exige `view_contacts` de usuário logado, com lote
   de 1 a 100 ids. Ou seja: um agendador nunca conseguiria acioná-la como está — a ponta que
   falta é na tela, não no banco.

### Decisão de produto pendente (por isso NÃO foi "terminada" nesta sessão)

Escrever a ponta solta sem a regra de negócio seria inventar comportamento. Falta você decidir:

- **Onde** os atributos comerciais (compras/RFM/estágio/score/sentimento/origem) devem
  aparecer — segmento do Talk X, filtro de contatos, CRM 360, ou os três.
- **Quando** sincronizar: ao abrir a tela (o desenho atual da edge), por botão explícito, ou
  por rotina (o que exige mudar a edge para aceitar credencial de serviço).

Nada foi apagado: tabela, RPCs, ação da edge e jobs continuam no lugar, prontos para serem
ligados assim que a regra existir.

## Por que a projeção está vazia: a corrente arrebenta ANTES (02/12/2026)

Rastreei a corrente inteira no banco oficial. A projeção não está vazia por falta de código —
está vazia porque o primeiro elo depende de uma **decisão do dono**, e tudo abaixo dele parou.

```
conversa encerrada  ->  trg_enqueue_crm_sync_from_closure  ->  crm_sync_outbox
   17 closures,                (trigger existe e funciona)        481 linhas:
   0 nos ultimos 30 dias                                          474 pending
                                                                     6 failed
                                                                     1 dead_letter
                                                                     0 processadas
                                        |
                                        v
                       cron 22 `crm-sync-outbox`, a cada 2 min
                       720 execucoes em 24h, ZERO falhas... e zero drenagem
                                        |
                                        v
                       trigger_crm_sync_outbox() retorna 0 na 1a linha:
                         crm_sync_outbox_cron_enabled() = FALSE
                         vault: crm_sync_outbox_url         -> NAO EXISTE
                         vault: crm_sync_outbox_cron_secret -> NAO EXISTE
                         (feature_flags 'crm.integration' ESTA ligada desde 13/10)
                                        |
                                        v
                       crm_contact_links: 0 linhas
                                        |
                                        v
                       attributesBatch le crm_contact_links -> nada a sincronizar
                                        |
                                        v
                       talkx_contact_attributes: 4.353 linhas, tudo no default
```

### O portão: `processOutbox` ESCREVE no CRM de terceiros

`supabase/functions/crm-integration/index.ts:626` chama
`externalClient.rpc('sync_interaction_from_zapp', ...)`: drenar o outbox **cria interações** no
banco do CRM 360 (`pgxfvjmuubtbowutlide`). O `AGENTS.md` declara esse banco **somente leitura**
para qualquer agente deste projeto.

Criar os 2 segredos do Vault hoje gravaria **474 interações** num sistema de terceiros, de uma
vez, sem volta. É decisão de negócio e de autorização, não de engenharia — e é exatamente por
isso que os 2 segredos nunca foram criados: quem construiu a corrente parou neste portão.

### Consequência para X037, X038 e os filtros comerciais

- **X038** (`attributesBatch`, `crm-integration/index.ts:842-882`) está **pronto e correto**. Não
  produz nada porque `crm_contact_links` está vazia. Agendar um job para ele agora criaria uma
  rotina que provadamente não faz nada — pior que deixar documentado.
- **X037** (a projeção) existe com RLS e as 2 RPCs. Fica no default até o elo de cima andar.
- **X126** (os 7 filtros de audiência): funil e RFM seguem desabilitados em
  `src/components/talkx/TalkXAudienceFilters.tsx:52-55`. Ligá-los exige o motor aceitar campo
  fora de `public.contacts` — é o **X100** nos docs, e o mecanismo que existiria para isso
  (`ponteOnly` + `p_contact_ids`) **não tem nenhum chamador** no repositório: `real_sector` e
  `real_uf` também falham fechados hoje.
- **RFM** depende de compras, que dependem do **X039**, que os próprios docs marcam **BLOQUEADO**
  com "Informações do dono" (`docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md:389`,
  TL-096/097/098).

### A ordem para destravar

1. O dono decide se o ZAPP pode **gravar** no CRM 360. Se sim: criar os 2 segredos do Vault pelo
   padrão de segredo dedicado (o mesmo da #3546 e do `ai_usage_outbox_drain_cron`), sem tocar no
   `CRON_SECRET` compartilhado, e drenar o outbox **em lote controlado**, não os 474 de uma vez.
2. Com vínculo existindo, agendar o job do X038 (a linha `sync_contact_attributes` já está em
   `talkx_data_jobs`, `enabled=true`, `interval_minutes=360`).
3. Com a projeção cheia, ligar o filtro de funil — o que exige a obra do X100.
4. RFM só depois da resposta do dono sobre X039/N36.

Nada foi apagado nem desligado. Tabela, RPCs, ação da edge, trigger, cron e flag seguem no lugar.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: attributesBatch em crm-integration
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Edge + RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Idem

## Dependências

X037

## Implementado (29/11/2026)

Migration `supabase/migrations/20261129181000_x038_atributos_em_lotes.sql`:

- RPC `talkx_apply_contact_attributes_batch(jsonb)` (`SECURITY DEFINER`, só `service_role`):
  merge campo a campo, ignora linha com id inválido ou contato inexistente em vez de abortar o
  lote, cria a linha se ainda não existir, marca `crm_synced_at` e devolve quantas linhas mudaram.
- Job `sync_contact_attributes` em `talkx_data_jobs` (a cada 360 min).
- Action `attributesBatch` na Edge `crm-integration`: até 100 contatos por chamada, exige
  `view_contacts`, junta `crm_contact_links` com o cadastro do CRM e só grava quem o CRM
  devolveu — contato sem resposta não entra como linha vazia.

**Verificado**: 6 cenários da RPC no Postgres (lote válido, merge por campo, reexecução = 0,
lote misto, criação de linha, payload inválido); permissões (`anon`/`authenticated` sem EXECUTE,
`service_role` com); migration reaplicada. `deno test crm-integration/index.test.ts` → **46/46**,
com 4 testes novos que **falham (3 de 4) quando a action é removida** e passam com ela.
`REPLAY=verde`.

## Critério de aceite

- attributesBatch em crm-integration
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO no código (09/12/2026) — os jobs rodam por cron via `talkx-data-jobs`; o defeito de paginação por empate de `linked_at` (a página seguinte descartava os vínculos empatados do `linkBatch`) foi corrigido com cursor composto `(linked_at, zapp_contact_id)`. **Verificação em produção pendente**: deploy da edge pós-correção e projeção alimentada sem confirmação; a action `attributesBatch` segue sem chamador no front.
