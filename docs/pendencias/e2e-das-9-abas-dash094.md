# DASH-094 — E2E das 9 abas

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3500 (parcial: UI e gating por papel; RLS real fica de fora)
  `e2e/dashboard-smoke.spec.ts` (projeto deslogado `chromium`, roda na PR sem credencial): admin vê e abre as 9 abas sem seção cair no fallback do `SectionErrorBoundary`; agente vê só Visão Geral, Metas e Satisfação e as 6 abas de gestão não existem na barra; caso vazio (Relatórios) e de erro cobertos junto com o E46.
  Fora: o backend é mockado (sessão falsa) — RLS real por papel e o papel supervisor (coberto só no teste unitário `DashboardView.test.tsx`) continuam dependendo de "Credencial E2E" e de usuários agente/supervisor semeados na suíte logada.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

E2E das 9 abas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Fluxos por papel
- **Existe hoje** (evidência da auditoria): Nenhum spec de dashboard em e2e/
- **Falta**: Specs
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