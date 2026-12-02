# X037 — Projeção talkx_contact_attributes

- **Estado**: ⚠️ NÃO IMPLEMENTADO (reaberto em 02/12/2026) — a projeção existe e está VAZIA em produção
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