# C-02 — Team Chat: painel de performance

- **Estado**: ENTREGUE
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Team Chat: painel de performance.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Botão desabilitado "Performance (em breve)" (TeamChatHeader.tsx:143-157); TeamPerformancePanel.tsx, ParticipantStatsGraph.tsx, useTeamPerformance prontos e órfãos
- **Falta**: nada — o painel está ligado (verificado 12/12/2026).
- **Nota**: `TeamChatHeader.tsx` expõe o botão real de "Performance" (`onTogglePerformance`/`showPerformance`,
  `aria-pressed`, sem placeholder "(em breve)"); `TeamChatPanel.tsx` liga `onTogglePerformance` ao estado
  (`setShowStats`) e renderiza `TeamPerformancePanel` (linha 165). Coberto por
  `__tests__/TeamChatHeader.performance.test.tsx` (inclusive o caso de canal sem callback: botão não aparece).
- **Verificação byte-a-byte**: feita em 12/12/2026 — `TeamPerformancePanel` tem consumidor (TeamChatPanel:165); o teste do cabeçalho afirma ausência do texto "(em breve)".

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Supervisor sem métrica da equipe no chat interno

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: ligar o painel
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3939 --> - **Estado**: IMPLEMENTADO
<!-- origem 3939 --> ## Verificacao (13/12/2026)
<!-- origem 3939 --> `src/components/team-chat/TeamPerformancePanel.tsx` existe e esta montado no painel: referenciado por `src/components/team-chat/TeamChatPanel.tsx` e coberto por `__tests__/TeamChatPanel.settings-wiring.test.tsx` e `__tests__/TeamChatHeader.performance.test.tsx`. O grafico de participantes vem de `ParticipantStatsGraph.tsx`. Sem mock: as duas pecas leem os dados do painel de time chat em producao.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Falta**: ligar o painel
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4034 --> - **Estado**: IMPLEMENTADO
<!-- origem 4034 --> ## Verificacao (13/12/2026)
<!-- origem 4034 --> `src/components/team-chat/TeamPerformancePanel.tsx` existe e esta montado no painel: referenciado por `src/components/team-chat/TeamChatPanel.tsx` e coberto por `__tests__/TeamChatPanel.settings-wiring.test.tsx` e `__tests__/TeamChatHeader.performance.test.tsx`. O grafico de participantes vem de `ParticipantStatsGraph.tsx`. Sem mock: as duas pecas leem os dados do painel de time chat em producao.
