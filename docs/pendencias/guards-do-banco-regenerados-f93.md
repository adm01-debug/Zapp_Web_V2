# F93 — Guards do banco regenerados

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Guards do banco regenerados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Catálogo/manifesto/grants
- **Existe hoje** (evidência da auditoria): Sync de artefatos (#1913)
- **Falta**: nada
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência final (12/12/2026)

- Os 4 artefatos existem e são regenerados pelo mesmo pipeline: `src/integrations/supabase/types.ts`
  (529.269 bytes), `supabase/schema-catalog.json` (289.637), `supabase/schema-manifest.json`
  (1.383.475), `scripts/db-audit/grants-baseline.json`. `.github/workflows/types-sync.yml` gera os quatro
  via `psql` (linhas 320–329), valida `types.ts` > 100KB e publica numa PR automática quando divergem.
- Guards offline rodados nesta conferência (`node --test` em `check-catalog-fresh`, `check-manifest-fresh`,
  `check-grants-fresh`, `check-triple-parity`, `supabase-usage-guard`, `check-migration-drift`):
  **222 testes, 222 pass**. `scripts/db-audit/supabase-usage-guard.mjs` compara todo `.from()`/`.rpc()` do
  código contra o catálogo, então contrato quebrado falha o CI, não passa invisível.
- Contagem real em produção vs. manifest de 09/12/2026: tabelas com RLS 232 vs. 230; funções 630 vs. 612;
  policies 543 vs. 536; triggers 177 vs. 173; views 14 vs. 14; índices 848 vs. 837. A defasagem é de um
  ciclo e é o próprio mecanismo que a corrige: a PR automática **#3847** (`app/github-actions`, "chore(db):
  sincronizar artefatos derivados do banco") carrega `types.ts` +201 linhas, catálogo +62, manifesto +193
  e `grants-baseline.json` +3.
- `docs/DB-INVENTORY.md` é atualizado por `scripts/ci/db-inventory-doc.unit.mjs`, que é parte
  do mesmo lote da #3847.
- Nada a implementar: o que faltava era a conferência, e ela fecha o item — mecanismo vivo, artefatos
  presentes, contrato coberto por teste. A #3847 é o pendente operacional (merge), não uma lacuna de
  implementação.

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Catálogo/manifesto/grants
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: IMPLEMENTADO
- **Falta**: nada
## Conferência final (12/12/2026)
- Os 4 artefatos existem e são regenerados pelo mesmo pipeline: `src/integrations/supabase/types.ts`
  (529.269 bytes), `supabase/schema-catalog.json` (289.637), `supabase/schema-manifest.json`
  (1.383.475), `scripts/db-audit/grants-baseline.json`. `.github/workflows/types-sync.yml` gera os quatro
  via `psql` (linhas 320–329), valida `types.ts` > 100KB e publica numa PR automática quando divergem.
- Guards offline rodados nesta conferência (`node --test` em `check-catalog-fresh`, `check-manifest-fresh`,
  `check-grants-fresh`, `check-triple-parity`, `supabase-usage-guard`, `check-migration-drift`):
  **222 testes, 222 pass**. `scripts/db-audit/supabase-usage-guard.mjs` compara todo `.from()`/`.rpc()` do
  código contra o catálogo, então contrato quebrado falha o CI, não passa invisível.
- Contagem real em produção vs. manifest de 09/12/2026: tabelas com RLS 232 vs. 230; funções 630 vs. 612;
  policies 543 vs. 536; triggers 177 vs. 173; views 14 vs. 14; índices 848 vs. 837. A defasagem é de um
  ciclo e é o próprio mecanismo que a corrige: a PR automática **#3847** (`app/github-actions`, "chore(db):
  sincronizar artefatos derivados do banco") carrega `types.ts` +201 linhas, catálogo +62, manifesto +193
  e `grants-baseline.json` +3.
- `docs/DB-INVENTORY.md` é atualizado por `scripts/ci/db-inventory-doc.unit.mjs`, que é parte
  do mesmo lote da #3847.
- Nada a implementar: o que faltava era a conferência, e ela fecha o item — mecanismo vivo, artefatos
  presentes, contrato coberto por teste. A #3847 é o pendente operacional (merge), não uma lacuna de
  implementação.
