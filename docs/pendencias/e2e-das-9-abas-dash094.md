# DASH-094 — E2E das 9 abas

- **Estado**: PARCIAL (01/12/2026) — PR #3500: UI e gating por papel cobertos com backend mockado; RLS real e papel supervisor no E2E faltam
  `e2e/dashboard-smoke.spec.ts` (projeto deslogado `chromium`, roda na PR sem credencial; 4/4 verdes local em 01/12/2026): admin vê e abre as 9 abas e, depois que as requisições de cada aba terminam, nenhuma seção cai no fallback do `SectionErrorBoundary` (nem texto `Erro em "…"` nem `[SectionError]` no console); agente vê só Visão Geral, Metas e Satisfação e as 6 abas de gestão não existem na barra; caso vazio (Relatórios) e de erro cobertos junto com o E46. O `OnboardingChecklist` flutuante é dispensado na spec (chave `checklist_dismissed_<id>`), porque cobre as abas da direita.
  Falta, em ordem: (1) usuários agente/supervisor semeados + "Credencial E2E" para a suíte logada; (2) spec logada percorrendo as abas por papel contra o banco real (prova RLS); (3) papel supervisor no E2E (hoje só no unitário `DashboardView.test.tsx`).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

E2E das 9 abas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Fluxos por papel
- **Existe hoje** (evidência da auditoria): Nenhum spec de dashboard em e2e/
- **Falta**: Specs (reverificado 10/12/2026 — confirmado: suíte logada hoje loga só 1 usuário real por execução (role=supervisor, seed-suite.mjs:75-77) — não há login real de agente/admin para provar RLS por papel nas 9 abas. Estender para múltiplos logins reais toca fixtures compartilhadas por vários outros specs de RLS (conversation/messaging/DASH-010/navegacao-modulos) — risco de regressão nesses specs e de estourar o teto de 75min dos 3 shards. Decisão de arquitetura/custo de CI do dono, não bug de 3 linhas.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regressão de dashboard só em produção

## Dependências

Credencial E2E

## Critério de aceite

- Fluxos por papel
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).