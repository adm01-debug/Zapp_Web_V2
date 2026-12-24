# Y17-01 — Botões só de ícone sem nome (142 nós)

- **Estado**: ENTREGUE — ✅ JÁ PRONTO (28/11/2026)
- **Prioridade**: P1
- **Evidência (28/11/2026)**: Ja estava pronto: `QueueCard.tsx:88`, `WarRoomAlertRow.tsx:34` e o restante com aria-label.

- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Botões só de ícone sem nome (142 nós).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: aria-label
- **Existe hoje** (evidência da auditoria): Ainda sem nome em src/components/queues/QueueCard.tsx:85, src/components/dashboard/WarRoomDashboard.tsx:76-78, src/components/dashboard/war-room/WarRoomAlertRow.tsx:32
- **Falta**: aria-label
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Leitor de tela inutilizável no War Room/Filas

## Dependências

Nenhuma registrada.

## Critério de aceite

- aria-label
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Os tres pontos da auditoria ja tem nome acessivel na `main`: `src/components/queues/QueueCard.tsx` (botao de remover atendente com `aria-label={`Remover ${...} da fila`}`), `src/components/dashboard/war-room/WarRoomAlertRow.tsx` (`aria-label={`Dispensar alerta: ${alert.title}`}`) e o botao de tela cheia de `WarRoomDashboard.tsx`, que hoje deriva o rotulo de `isFullscreen` sincronizado por `fullscreenchange`. Nenhum botao de icone do War Room ficou sem nome.

Auditoria de 12/10/2026 desatualizada; conferencia no codigo da `main` em 13/12/2026. Nenhuma linha alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ JÁ PRONTO (28/11/2026)
