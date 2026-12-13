# FILA-PER — Alertas de fila persistidos

- **Estado**: PARCIAL — código completo na PR #3924; falta aplicar a migration em produção
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Alertas de fila persistidos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Alerta com histórico
- **Existe hoje** (evidência da auditoria): Dispensar é estado local (QueuesView.tsx:31)
- **Falta**: Tabela/estado persistente
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O alerta volta ao recarregar; sem histórico

## Dependências

Nenhuma registrada.

## Critério de aceite

- Alerta com histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementação — 13/12/2026

A tabela `public.queue_alert_dismissals` **já existia em produção**, criada por outro agente: `id`,
`queue_id`, `alert_type`, `kind` (`dismiss`/`restore`), `severity`, `metric_value`, `threshold_value`,
`profile_id`, `created_at`, índice `(queue_id, alert_type, profile_id, created_at DESC)`, RLS
(`own_read`, `own_insert` = da fila ou admin/supervisor) e GRANTs. Mas tinha **0 linhas, nenhuma
referência no `src/` e nenhuma migration no repositório** — ou seja, trabalho parcial sem consumidor
e sem como nascer em ambiente novo. Finalizado nesta rodada:

- `supabase/migrations/20261213140000_filaper_queue_alert_dismissals.sql` (novo): reproduz o schema
  real **idempotente** (tabela, índice, RLS, policies, GRANTs, `COMMENT`), conferido coluna a coluna,
  constraint a constraint e policy a policy contra `information_schema`/`pg_constraint`/`pg_policy`
  de produção.
- `src/hooks/queues/useQueueAlertDismissals.ts` (novo): lê o histórico e expõe `dismissedKeys`;
  `dismiss(alerta)` grava `kind='dismiss'` com `severity`, `metric_value` (medido) e
  `threshold_value` (limite); `restoreAll()` grava `kind='restore'`. Vale o registro **mais recente**
  de (fila, tipo) — o histórico não é apagado. O par original é guardado na leitura porque a chave
  `fila-tipo` não é reversível (o id da fila também tem hífen).
- `src/components/queues/QueuesView.tsx`: `useState<Set>` da tela trocado pelo hook; nova faixa
  "N alertas dispensados por você" com botão **Mostrar dispensados**; erro de gravação devolve o
  alerta em vez de fingir que sumiu.
- Leitura e gravação tolerantes: base sem a migration ou falha de rede não derrubam a lista de filas —
  a tela só informa que não salvou.
- `src/integrations/supabase/types.ts`: tabela tipada (`severity` é `NOT NULL` com default `'warning'`,
  `metric_value`/`threshold_value` anuláveis, `profile_id` default `auth.uid()`).

Verificado: `tsc --noEmit -p tsconfig.app.json` sem erro; `vitest run` 18/18 nos testes de fila
(8 novos em `useQueueAlertDismissals.test.tsx`: mapper, dispensa com medição, falha que devolve o
alerta, restore com par original) e os 3 testes de `QueuesView` seguem verdes.

**Pendente honesto**: a migration ainda não foi aplicada em produção (a tabela já está lá, então não há
pressa funcional); quando aplicada em ambiente novo é que a feature nasce inteira.
