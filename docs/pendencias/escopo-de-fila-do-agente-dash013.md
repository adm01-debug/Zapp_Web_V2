# DASH-013 — Escopo de fila do agente

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Escopo de fila do agente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Agente vê pendências não atribuídas das suas filas
- **Existe hoje** (evidência da auditoria): RPC filtra c.assigned_to = e.agent (20261006064630_.sql:57) e depois conta assigned_to IS NULL → "pendentes" do agente é sempre 0
- **Falta**: Separar escopo de fila do pessoal
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agente não vê fila esperando

## Dependências

Nenhuma registrada.

## Critério de aceite

- Agente vê pendências não atribuídas das suas filas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto

**✅ IMPLEMENTADO.**

A causa descrita pela auditoria estava certa e já havia sido corrigida pela
`20261204080000_dash013_pendentes_fila_agente.sql`: o card "Fila" saiu do recorte
`estoque` (que filtra `assigned_to = e.agent` e por isso nunca enxerga contato sem
responsável) e passou a usar a CTE `fila`, que recorta só por fila e exclui o que
está encerrado.

Na revisão de 05/12/2026 o mesmo defeito foi encontrado **de volta** no banco: a
`20261204180000_dash051_sla_rate_elegibilidade.sql` (DASH-051, corrigir o
denominador do `slaRate` por fila) redefiniu `dashboard_contact_counts` a partir de
uma cópia anterior à DASH-013 e levou o `pending` de volta para `estoque`.

Correção: `20261204160000_dash013_card_fila_preservado_na_dash051.sql` reaplica a
RPC com a CTE `fila`, preservando o denominador da DASH-051 e a trava E33 da
DASH-024. A guarda de vigência de `scripts/db-audit/dashboard-rls-authorization.test.sh`
passou a apontar para a nova definição vigente.

### Evidência

| Cenário | Resultado |
|---|---|
| DASH-051 sozinha, Q1 com 3 na fila + 2 do agente + 1 encerrado | `pending = 0` (defeito reproduzido) |
| DASH-013 restaurada, mesma base | `pending = 3` |
| `p_agent` preenchido | `pending = 3` (não é mais filtrado pelo agente) |
| Recorte de outra fila | `pending = 0` |
| `myActive` / `queues[].inService` | `2` / `2` — inalterados |

Postgres 17 descartável com o schema mínimo; `check-migration-drift` e
`dashboard-rls-authorization.test.sh` verdes.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
