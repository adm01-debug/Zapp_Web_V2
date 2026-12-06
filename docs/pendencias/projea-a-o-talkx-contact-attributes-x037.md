# X037 — Projeção talkx_contact_attributes

- **Estado**: IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Projeção talkx_contact_attributes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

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