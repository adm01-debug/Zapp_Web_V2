# DASH-008 — Períodos padronizados (São Paulo)

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3498
  - `useSLAMetrics.getPeriodStart` (hoje/semana seg-dom/mês), `useSLAHistory` (início da janela, dias e chave de cada registro) e a série diária do `useAIStats` (chaves e rótulo `dd/MM`) passam a usar o fuso do app (`src/lib/localDay.ts`), não o do navegador.
  - Testes com o processo em UTC: `src/hooks/sla/__tests__/periodosFusoSP.test.ts`, `src/hooks/analytics/__tests__/useAIStats.fusoSP.test.tsx`; o `it.fails` do rótulo em `useAIStats.test.tsx` virou `it`.
  - Fora (à época): a janela de leitura do `useAIStats` continuava móvel (N×24h). **Fechado em 04/12/2026**: a janela agora começa no 00:00 de São Paulo do primeiro dia do período (`appDayStart`), a mesma régua dos baldes, e o período anterior termina exatamente onde o atual começa.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Períodos padronizados (São Paulo).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mesmo fuso em front/SQL/relatório
- **Existe hoje** (evidência da auditoria): RPC com fuso SP; hooks usam relógio local (useAIStats.ts:66-68, useSLAMetrics.ts:59-66)
- **Falta**: Fuso único
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Contagem "hoje" difere conforme o navegador

## Dependências

Nenhuma registrada.

## Critério de aceite

- Mesmo fuso em front/SQL/relatório
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).