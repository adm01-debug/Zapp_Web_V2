# PAR-077 — Roteador sticky + round-robin + skills

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3522
  - O diálogo Editar fila (card da fila e botão Configurar) agora grava distribuição, "manter o último atendente" (sticky), limite de conversas por atendente, fila de transbordo (sem a própria fila) e pausa, com estados de carregando/erro da lista de filas.
  - Só os campos de roteamento alterados vão no update (fila carregada sem eles não é sobrescrita); ciclo de transbordo (erro 23514 do trigger) vira o aviso "Transbordo em ciclo".
  - Cadastro de requisitos de habilidade por fila **já existe** (`queue_skill_requirements` + `SkillBasedRoutingSettings.tsx`), então não era resíduo.
  - Resíduo fechado em 06/12/2026: o card da fila agora mostra o roteamento (seção "Como distribui") e a pausa. Sem ensaio real em produção.
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Roteador sticky + round-robin + skills.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: ticket-router, sticky_assignments, queue_routing_rules
- **Existe hoje** (evidência da auditoria): Só skill_based_assign manual (src/components/settings/SkillBasedRoutingSettings.tsx:129)
- **Falta**: Roteador automático
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Resíduo fechado (06/12/2026) — roteamento visível no card

O card da fila exibia só nome, cor, membros e espera: fila em "menos ocupado" parecia rodízio, fila pausada parecia no ar e transbordo era invisível.

| Peça | Onde |
|---|---|
| Seção "Como distribui" com rótulo de `distribution` | `src/components/queues/QueueCard.tsx` (`data-testid="queue-roteamento-{id}"`) |
| Badge "Pausada" no cabeçalho + "Não recebe novas conversas" na seção | `QueueCard.tsx` |
| Badges condicionais: "Mantém o último atendente", "Até N conversas por atendente", "Transborda para {nome}" | `QueueCard.tsx` |
| Nota de regra para `distribution = 'skill'` (sem habilidades cadastradas funciona como menos ocupado) | `QueueCard.tsx` |
| Nome da fila de destino resolvido na lista | `src/components/queues/QueuesView.tsx` (`overflowQueueName`) |
| Prova | `src/components/queues/__tests__/QueueCard.roteamento.test.tsx` — 3/3 (padrão sem badges, tudo ligado, pausada + skill) |

Os campos já vinham do banco: `QueueService.fetchQueues()` usa `select('*')` sobre `queues`, que tem `distribution`, `sticky_enabled`, `max_per_agent`, `overflow_queue_id` e `paused` (`supabase/migrations/20261011193310_queues_distribution_overflow.sql:29-40`).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Igual a DIST-1

## Dependências

Nenhuma registrada.

## Critério de aceite

- ticket-router, sticky_assignments, queue_routing_rules
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3522) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3522
