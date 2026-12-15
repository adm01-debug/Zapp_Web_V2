# E48 — Observabilidade por instância

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Observabilidade por instância.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Painel de volume/erros
- **Existe hoje** (evidência da auditoria): Logs por instance_id existem
- **Falta**: nada — o painel por instância existe (verificado 12/12/2026).
- **Nota**: `src/components/monitoring/MonitoringHealthLogs.tsx` tem filtro por instância (lista de `instance_id`
  únicos, linha 36) além de status e busca; `src/components/monitoring/hooks/useMonitoringData.ts` agrupa os logs
  por `instance_id` (linha 27) e devolve, por instância, `lastError`/uptime (linhas 34-38) para o painel de
  monitoramento. Volume e erros por instância ficam visíveis na mesma tela.
- **Verificação byte-a-byte**: feita em 12/12/2026 — os dois arquivos acima existem e estão ligados ao `EvolutionMonitoringDashboard`/`DiagnosticsView`; nenhum agrupamento usa índice posicional, tudo deriva de `instance_id`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Painel de volume/erros
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — o painel por instância existe (verificado 12/12/2026).
- **Nota**: `src/components/monitoring/MonitoringHealthLogs.tsx` tem filtro por instância (lista de `instance_id`
  únicos, linha 36) além de status e busca; `src/components/monitoring/hooks/useMonitoringData.ts` agrupa os logs
  por `instance_id` (linha 27) e devolve, por instância, `lastError`/uptime (linhas 34-38) para o painel de
  monitoramento. Volume e erros por instância ficam visíveis na mesma tela.
- **Verificação byte-a-byte**: feita em 12/12/2026 — os dois arquivos acima existem e estão ligados ao `EvolutionMonitoringDashboard`/`DiagnosticsView`; nenhum agrupamento usa índice posicional, tudo deriva de `instance_id`.
