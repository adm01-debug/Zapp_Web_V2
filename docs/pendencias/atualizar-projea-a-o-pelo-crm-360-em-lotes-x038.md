# X038 — Atualizar projeção pelo CRM 360 em lotes

- **Estado**: IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Atualizar projeção pelo CRM 360 em lotes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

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