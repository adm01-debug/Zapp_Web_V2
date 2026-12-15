# FILA-AL — Alertas de fila "tempo de espera" e "mensagens pendentes"

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Alertas de fila "tempo de espera" e "mensagens pendentes".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Calcular os outros 2 (avg_wait_minutes e messages_pending)
- **Prova de hoje**: src/hooks/business/useQueueGoals.ts:61-66 QUEUE_GOAL_METRICS traz os 4 (waiting_contacts, avg_wait_minutes, messages_pending, assignment_rate) e :109 chama rpc('rpc_queue_goal_metrics'). Banco: public.rpc_queue_goal_metrics() existe e sua definicao contem avg_wait_minutes e messages_pending (pg_get_functiondef, flags tem_avg_wait=true, tem_msg_pending=true) e usa is_admin_or_supervisor para visibilidade. Front ligado: src/components/queues/QueuesView.tsx:61-105 percorre QUEUE_GOAL_METRICS e gera alerta por metrica, :34-45 texto dos 4 tipos, :139 renderiza <QueueAlertsDisplay>; src/components/queues/QueueAlertsDisplay.tsx:20-26 rotula os 4 tipos. Rota: src/pages/ViewRouter.tsx:50 'queues' -> QueuesView (src/pages/lazyViews.ts:9). Testes: src/components/queues/__tests__/QueuesView.metricasRpc.test.tsx:21-38 e QueuesView.test.tsx:32-47 cobrem avg_wait_minutes/messages_pending (inclusive NULL = nao medido).

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 4 tipos de QueueAlert
- **Existe hoje** (evidência da auditoria): Metas configuráveis (QueueGoalsDialog.tsx:134,202), mas só waiting_contacts e assignment_rate são calculados (src/components/queues/QueuesView.tsx:33-50)
- **Falta**: Calcular os outros 2
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Meta de espera configurada não gera alerta

## Dependências

Nenhuma registrada.

## Critério de aceite

- 4 tipos de QueueAlert
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
