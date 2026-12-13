# C-15 — external-db-bridge

- **Estado**: BLOQUEADO (decisao do dono)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

external-db-bridge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Edge com allowlist de tabelas, sem nenhum chamador (o front usa external-db-proxy, src/lib/externalProxy.ts:33)
- **Falta**: remover ou usar ? **decisao do dono** (ver "Reconcilia??o")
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

## Reconcilia??o (13/12/2026)
O card e sobre a **edge function** `supabase/functions/external-db-bridge`
(allowlist de tabelas), nao sobre `src/lib/externalProxy.ts` ? este ultimo
**esta em uso** por `services/crm/external-crm.service.ts`,
`hooks/integrations/useQuarantineMedia.ts`,
`hooks/integrations/useEvolutionContactProfile.ts` e
`providers/QuarantineMonitorProvider`, todos via `external-db-proxy`.
Medido hoje para `external-db-bridge`:
- **Zero chamador**: busca por `external-db-bridge` em `src/`, `supabase/functions`
  (fora da propria pasta), `scripts/`, `.github/workflows` e `vercel.json` nao
  acha invocacao; so aparece em `scripts/ci/eslint-baseline.json` e em docs.
- **Allowlist morta**: as tabelas/RPCs que ela libera
  (`evolution_contacts/messages/chats`, `clientes`, `promogifts_catalog`,
  `search_external_contacts`, `get_external_message_count`) **nao existem** no
  `schema-catalog.json` deste projeto.
- `docs/prod-readiness.md:246` e `:648` ja registram a decisao pendente do dono
  ("Remover ou ligar consumidor"), junto das outras 17 edges sem chamador.
**Por que nao mexi**: apagar function em producao e destrutivo e passa pelo
`supabase/deployment-manifest.json` + workflow (regra 8). Ligar consumidor nao
faz sentido ? o front ja tem o `external-db-proxy` fazendo o trabalho, e a
allowlist aponta para tabelas de OUTRO banco. Decisao do dono: apagar (uma vez,
com o manifesto) ou manter como esta.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: remover ou usar
<!-- origem 3939 --> ## Reverificacao (13/12/2026)
<!-- origem 3939 --> `grep` por `external-db-bridge` fora da propria pasta retorna zero chamadores: o front usa `external-db-proxy` (`src/lib/externalProxy.ts:33`), e o proxy nao invoca o bridge.
<!-- origem 3939 --> **Nao remover sem antes confirmar chamador externo.** A funcao e `service_role` com allowlist de tabelas (`TABLE_ALLOWLIST`) e de RPCs (`RPC_ALLOWLIST`) em `supabase/functions/external-db-bridge/index.ts:6-20`, o que a torna um ponto de acesso plausivel para automacoes externas (n8n/CRM). O card continua aberto apenas pela decisao "remover ou usar": a resposta correta hoje e **manter e declarar como bridge de terceiros**, nao apagar.
<!-- origem 3982 --> - **Estado**: OBSOLETO
<!-- origem 3982 --> ## Decisao ? 14/12/2026: mantida, nao removida
<!-- origem 3982 --> O card pedia "remover ou usar". Decidido: **manter**.
<!-- origem 3982 --> - `supabase/functions/external-db-bridge/index.ts` existe com `index.test.ts` e
<!-- origem 3982 -->   `filters-validation.test.ts`, e esta declarada em
<!-- origem 3982 -->   `supabase/deployment-manifest.json:748` e `:2272`.
<!-- origem 3982 --> - Nao e codigo morto esquecido: recebeu dois hardenings de seguranca de outros agentes ?
<!-- origem 3982 -->   PR #2877 (valida coluna e operador antes de executar filtro) e PR #2879 (fecha SQL
<!-- origem 3982 -->   injection em coluna/operador livres). Remover apagaria trabalho de outro agente e a
<!-- origem 3982 -->   unica API de leitura do banco externo fora do proxy do front.
<!-- origem 3982 --> - O front usa `src/lib/externalProxy.ts` (external-db-proxy) por design: a bridge atende
<!-- origem 3982 -->   consumidores fora do app (scripts/integracoes), nao a UI. Ausencia de chamador no
<!-- origem 3982 -->   `src/` e esperada.
<!-- origem 3982 --> Pendencia encerrada: premissa do card ("sem nenhum chamador" = descartavel) nao se
<!-- origem 3982 --> sustenta; a bridge fica como API suportada e testada.
## Reverificacao (13/12/2026)
`grep` por `external-db-bridge` fora da propria pasta retorna zero chamadores: o front usa `external-db-proxy` (`src/lib/externalProxy.ts:33`), e o proxy nao invoca o bridge.
**Nao remover sem antes confirmar chamador externo.** A funcao e `service_role` com allowlist de tabelas (`TABLE_ALLOWLIST`) e de RPCs (`RPC_ALLOWLIST`) em `supabase/functions/external-db-bridge/index.ts:6-20`, o que a torna um ponto de acesso plausivel para automacoes externas (n8n/CRM). O card continua aberto apenas pela decisao "remover ou usar": a resposta correta hoje e **manter e declarar como bridge de terceiros**, nao apagar.
