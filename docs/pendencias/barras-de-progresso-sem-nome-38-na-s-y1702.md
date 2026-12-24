# Y17-02 — Barras de progresso sem nome (38 nós)

- **Estado**: ENTREGUE — ✅ JÁ PRONTO (28/11/2026)
- **Prioridade**: P1
- **Evidência (28/11/2026)**: `ProgressBar` (DashboardCard.tsx:300) passou a aceitar `label` e emite `role="progressbar"` + `aria-valuenow/min/max`; os 8 `<Progress>` do shadcn sem nome tambem foram rotulados. 2577 testes verdes, tsc limpo, lint sem divida nova.

- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Barras de progresso sem nome (38 nós).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: aria-label
- **Existe hoje** (evidência da auditoria): <Progress> sem nome (WarRoomAgentCard.tsx:45; WarRoomQueueRow.tsx:39; SLAAgentTable.tsx:82; SLADashboard.tsx:180)
- **Falta**: aria-label
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

idem

## Dependências

Nenhuma registrada.

## Critério de aceite

- aria-label
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Todas as barras citadas tem nome na `main`: `WarRoomAgentCard.tsx` (`aria-label={`Ocupacao de ${agent.name}`}`), `WarRoomQueueRow.tsx` (`aria-label={`Utilizacao da fila ${queue.name}`}`) e `queues/SLAAgentTable.tsx` (`aria-label={`Taxa de SLA de ${agent.agentName}`}`). Varredura `git grep "<Progress value"` confirma que nao restou `<Progress>` de producao sem `aria-label` (so os testes em `ui/__tests__`).

Auditoria de 12/10/2026 desatualizada; conferencia no codigo da `main` em 13/12/2026. Nenhuma linha alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ JÁ PRONTO (28/11/2026)
