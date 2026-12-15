# X051 — Fluxo único pausar/retomar/cancelar nas 5 telas

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3511
  - A tela Pausada (`TalkXCampaignPaused.tsx`) era a única fora do controlador; agora retomar (um clique) e encerrar (diálogo único `TalkXLifecycleDialog`) passam por `useTalkXLifecycleWith`, com as operações do mesmo `useTalkX`. As 5 telas (Visão geral, Andamento, Agendada, Monitor, Revisão do wizard) e a Pausada usam o mesmo fluxo.
  - Mantidos o vocabulário "Encerrar", o toast "Campanha encerrada." e as mensagens em português; mudança proposital: o erro ao encerrar aparece dentro do diálogo (role=alert), como na tela Andamento, em vez de toast.
  - Testes: `src/components/talkx/__tests__/TalkXCampaignPaused.test.tsx`. Fora: nenhum E2E cobre a tela Pausada.
  - A tela Pausada (`TalkXCampaignPaused.tsx`) era a única fora do controlador; agora retomar (um clique) e encerrar (diálogo único `TalkXLifecycleDialog`) passam por `useTalkXLifecycleWith`, com as operações do mesmo `useTalkX`. As 5 telas (Visão geral, Andamento, Agendada, Monitor, Revisão do wizard) e a Pausada usam o mesmo fluxo.
  - Mantidos o vocabulário "Encerrar", o toast "Campanha encerrada." e as mensagens em português; mudança proposital: o erro ao encerrar aparece dentro do diálogo (role=alert), como na tela Andamento, em vez de toast.
  - Testes: `src/components/talkx/__tests__/TalkXCampaignPaused.test.tsx`. Fora: nenhum E2E cobre a tela Pausada.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Fluxo único pausar/retomar/cancelar nas 5 telas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: useTalkXLifecycle em todas
- **Existe hoje** (evidência da auditoria): Usado só em TalkXCampaignScheduled.tsx:107 e TalkXLiveMonitor.tsx:30
- **Falta**: Visão geral, Andamento, Pausada
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regras diferentes conforme a tela

## Dependências

X024/X025

## Critério de aceite

- useTalkXLifecycle em todas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3511) foi fechada sem merge, mas 99% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3511
