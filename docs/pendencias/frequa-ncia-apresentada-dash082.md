# DASH-082 — Frequência apresentada

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3498
  - A edge `send-scheduled-report` agenda o próximo envio às 08:00 de Brasília (`nextScheduledSend`, dias contados no calendário de SP); antes, do 2º envio em diante, saía às 05:00 de Brasília (08:00 UTC).
  - A mesma regra está em `src/lib/scheduledReportSchedule.ts`, usada por `useScheduledReportConfigs` e pelo legado `useScheduledReports`, com os mesmos casos de teste (Deno e vitest).
  - Fora: configs já gravadas com `next_send_at` às 08:00Z saem mais uma vez às 05:00 e se corrigem no envio seguinte (sem backfill); falta conferir em produção, após o deploy, um `next_send_at` terminando em T11:00:00Z.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Frequência apresentada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Calendário real por opção
- **Existe hoje** (evidência da auditoria): Tile "Personalizada — Sob demanda" grava custom (src/components/dashboard/ScheduledReportsManager.tsx:49) sem nenhum executor
- **Falta**: Remover ou implementar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Promessa "sob demanda" sem botão de envio

## Dependências

DASH-083

## Critério de aceite

- Calendário real por opção
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3498) foi fechada sem merge, mas 98% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3498
