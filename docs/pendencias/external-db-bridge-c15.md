# C-15 — external-db-bridge

- **Estado**: OBSOLETO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

external-db-bridge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Edge com allowlist de tabelas, sem nenhum chamador (o front usa external-db-proxy, src/lib/externalProxy.ts:33)
- **Falta**: remover ou usar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Superfície com service role sem uso

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Decisao ? 14/12/2026: mantida, nao removida

O card pedia "remover ou usar". Decidido: **manter**.

- `supabase/functions/external-db-bridge/index.ts` existe com `index.test.ts` e
  `filters-validation.test.ts`, e esta declarada em
  `supabase/deployment-manifest.json:748` e `:2272`.
- Nao e codigo morto esquecido: recebeu dois hardenings de seguranca de outros agentes ?
  PR #2877 (valida coluna e operador antes de executar filtro) e PR #2879 (fecha SQL
  injection em coluna/operador livres). Remover apagaria trabalho de outro agente e a
  unica API de leitura do banco externo fora do proxy do front.
- O front usa `src/lib/externalProxy.ts` (external-db-proxy) por design: a bridge atende
  consumidores fora do app (scripts/integracoes), nao a UI. Ausencia de chamador no
  `src/` e esperada.

Pendencia encerrada: premissa do card ("sem nenhum chamador" = descartavel) nao se
sustenta; a bridge fica como API suportada e testada.
