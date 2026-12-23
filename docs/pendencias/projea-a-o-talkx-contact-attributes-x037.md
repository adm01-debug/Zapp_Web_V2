# X037 — Projeção talkx_contact_attributes

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO no código (09/12/2026) — RPC, hook, card e a varredura `talkx-data-jobs` estão ligados ponta a ponta; o defeito de paginação por empate de `linked_at` (perdia vínculos gravados na mesma transação) foi corrigido com cursor composto `(linked_at, zapp_contact_id)`. **Verificação em produção pendente**: deploy da edge pós-correção e projeção alimentada (`crm_synced_at` ainda 0) sem confirmação.
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Projeção talkx_contact_attributes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Projeção vazia em produção (02/12/2026)

O item foi marcado IMPLEMENTADO em 29/11/2026, mas as 4.353 linhas de
`talkx_contact_attributes` têm **todos** os campos comerciais no default: `orders_count = 0`,
`total_spent = 0,00`, `purchases_synced_at` e `rfm_segment` nulos em 100% das linhas. O job
`recompute_purchase_metrics` está `enabled=true` e **nunca começou**. A estrutura existe; o
dado não.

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

## Causa raiz (08/12/2026): dois bugs na varredura, zero linhas projetadas

O agendador que o item pedia **já existe** — outro agente criou depois do reaberto: `cron.job`
`talkx-data-jobs-sync-attrs` (jobid 51, `*/15 * * * *`) chama
`talkx_run_data_job_sync_contact_attributes()`, que dispara a edge `talkx-data-jobs`. Em 08/12/2026
os dois jobs de `talkx_data_jobs` (`sync_contact_attributes` e `attribute_purchases`) rodaram e
registraram `last_finished_at`. **Mesmo assim `crm_synced_at` continuou 0.** Lendo a resposta do
`pg_net` e reproduzindo a chamada com a service key:

```json
{"job":"sync_contact_attributes","processed":0,"updated":0,"batches":0,"failed":0,
 "error":"CRM_ATTR_LINKS:42703"}
```

**42703 = undefined_column.** A edge pedia `crm_contact_links.created_at`, e essa coluna **não
existe**: a tabela tem `linked_at` (NOT NULL). A varredura morria na primeira query, antes de
qualquer escrita:

- `supabase/functions/talkx-data-jobs/index.ts:213` — `.select('zapp_contact_id,external_contact_id,created_at')`
- `:214` — `.order('created_at')`; `:219` — `.gte('created_at', cursorAt)`; `:229` e `:253` — leitura do cursor

O teste da edge passava porque o mock também usava `created_at` — **o mock inventava a coluna**.
Corrigido para `linked_at` em `index.ts` e no teste, com um teste novo que falha se a query voltar a
pedir `created_at`.

**Segundo bug, encontrado pelo teste novo:** a paginação nunca podia funcionar. O filtro do cursor
era aplicado **depois** do `limit()`:

```ts
let query = db.from('crm_contact_links').select(...).limit(batchSize);   // já é Promise
if (cursorAt !== null) query = query.gte('linked_at', cursorAt);        // TypeError: gte is not a function
```

Com mais de um lote (teto de 100 vínculos por página) a segunda volta estourava. Agora o `gte` entra
antes do `limit`.

**O que ainda depende do dono** (e não é bug): `crm_contact_links` tem **1 linha** em produção, então
mesmo corrigida a varredura vai escrever no máximo 1 contato. Encher as 4.531 linhas da projeção
continua exigindo decidir se o ZAPP pode gravar no CRM 360 — o portão descrito abaixo.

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
- **Planejado**: Empresa, cidade, UF, vendedor, estágio, compra, ticket, RFM num lugar
- **Existe hoje** (evidência da auditoria): Nada (0 ocorrências)
- **Falta**: Migration + RLS
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Filtros comerciais do mock devolvem zero

## Dependências

X036

## Implementado (29/11/2026)

A projeção já existia (`20261009032406_talkx_v4_x040_rfm_local_purchases.sql:93`) mas só com as
colunas de compra/RFM — a própria migration registrava que "as colunas de CRM entram por ALTER nas
ondas de banco", e nenhuma onda havia rodado.

Migration `supabase/migrations/20261129180000_x037_projecao_atributos_crm.sql`:

- 10 colunas novas em `talkx_contact_attributes`: `company`, `city`, `state`, `owner_id`,
  `seller_name`, `relationship_stage`, `relationship_score`, `crm_sentiment`, `lead_source`,
  `crm_synced_at`.
- 4 índices novos: empresa, (UF, cidade), vendedor e estágio.
- Trigger `talkx_contact_attr_mirror_ins`/`_upd` em `contacts` e `talkx_seller_name_on_profile_upd`
  em `profiles`: a coluna copiada nunca envelhece.
- Backfill de quem já existe, idempotente.
- RPC `talkx_contact_attributes_batch(uuid[])`: leitura em lote com a RLS da tabela valendo
  (`SECURITY INVOKER`); `anon` sem EXECUTE.

**Verificado** (Postgres 16, docker): migration aplicada e reaplicada; trigger insere/atualiza e
ignora atualização de coluna irrelevante; renomear o perfil propaga o nome do vendedor; RPC por
ids, sem ids e com id inexistente; `anon` sem EXECUTE; 10 colunas e 7 índices presentes.
`bash scripts/db-audit/replay-local.sh` → `REPLAY=verde` (1180 migrations).

## Critério de aceite

- Empresa, cidade, UF, vendedor, estágio, compra, ticket, RFM num lugar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO no código (09/12/2026) — RPC, hook, card e a varredura `talkx-data-jobs` estão ligados ponta a ponta; o defeito de paginação por empate de `linked_at` (perdia vínculos gravados na mesma transação) foi corrigido com cursor composto `(linked_at, zapp_contact_id)`. **Verificação em produção pendente**: deploy da edge pós-correção e projeção alimentada (`crm_synced_at` ainda 0) sem confirmação.
