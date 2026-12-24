# SLA-MON — Monitor de violação de SLA no servidor

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Monitor de violação de SLA no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Alerta sem depender de tela aberta
- **Existe hoje** (evidência da auditoria): O monitor roda no navegador a cada 60s com JWT de admin/supervisor (src/hooks/business/useWarRoomAlerts.ts; MODULO_CATALOGO…:259)
- **Falta**: Job no servidor (pg_cron/edge)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem admin com o painel aberto, ninguém recebe alerta de SLA

## Dependências

Nenhuma registrada.

## Critério de aceite

- Alerta sem depender de tela aberta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — 05/12/2026

**✅ IMPLEMENTADO.** O monitor deixou de depender de tela aberta.

| Peça | Onde | O que faz |
| --- | --- | --- |
| Chave do incidente (fonte única) | `src/lib/slaIncidentKey.ts` | FNV-1a 64 bits em duas passadas sobre o conjunto **ordenado** de ids; separador `0x2c` para `['a','bc']` diferir de `['ab','c']`. |
| Monitor do navegador | `src/hooks/business/useWarRoomAlerts.ts` | Passou a **importar** a chave (`export { slaIncidentKey }` reexportado para compatibilidade). Nada muda no comportamento. |
| Monitor do servidor | `supabase/migrations/20261204170000_slamon_monitor_no_servidor.sql` | `public.sla_incident_key(text[])` reproduz a chave em PL/pgSQL; `public.sla_monitor_check()` (SECURITY DEFINER) varre `conversation_sla.first_response_breached = true` e faz INSERT idempotente em `warroom_alerts` pela `dedupe_key` (índice único parcial). Retorna `'criado'`, `'existe'` ou `'sem-violacao'`. |
| Agendamento | mesma migration | `cron.schedule('slamon-monitor', '*/15 * * * *', …)`, no mesmo padrão da L-09 (tolera ambiente sem `pg_cron`). |
| Prova do contrato | `src/lib/__tests__/slaIncidentKey.contract.test.ts` | Vetores medidos em Postgres 17 e conferidos contra a função TS: `3113b4bdbaa4292b`, `9555fbd76173c343`, `841afa8b6c8c6731`, vazio `811c9dc5c2b2ae35`. |

**Validação executada** (Postgres 17 descartável, migration aplicada de ponta a ponta):

- hash SQL == hash TS nos 4 vetores (byte a byte);
- 1ª chamada → `criado`; 2ª chamada sem mudança → `existe` (uma única linha em `warroom_alerts`);
- novo breach no conjunto → `criado` (2ª linha);
- todas resolvidas → `sem-violacao`;
- incidente reaberto → `criado`, e repetição → `existe` (sem duplicar).

`tsc -b --noEmit` RC=0, `eslint` RC=0, drift de migrations OK (1.207 arquivos).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
