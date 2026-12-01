# IA-118 — Períodos gerenciais uniformes

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3507 (parcial: "expediente" fica de fora)
  - Contrato único `src/lib/managerialPeriods.ts`: "hoje" = desde 00:00 de São Paulo (`appDayStart`), "últimas 24h" = janela móvel; rótulos com horário de SP.
  - Copiloto do supervisor (`src/components/admin/SupervisorCopilot.tsx`) conta mensagens nos dois recortes, declara ambos no contexto e o prompt manda usar "hoje" quando a pergunta diz "hoje".
  - Fora: "expediente" (horário é por conexão; falta definir qual vale para métrica gerencial) e o "Hoje" de `useSLAMetrics`/`useAIStats` (escopo do DASH-008).
  - Contrato único `src/lib/managerialPeriods.ts`: "hoje" = desde 00:00 de São Paulo (`appDayStart`), "últimas 24h" = janela móvel; rótulos com horário de SP.
  - Copiloto do supervisor (`src/components/admin/SupervisorCopilot.tsx`) conta mensagens nos dois recortes, declara ambos no contexto e o prompt manda usar "hoje" quando a pergunta diz "hoje".
  - Fora: "expediente" (horário é por conexão; falta definir qual vale para métrica gerencial) e o "Hoje" de `useSLAMetrics`/`useAIStats` (escopo do DASH-008).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Períodos gerenciais uniformes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Hoje/24h/expediente coerentes
- **Existe hoje** (evidência da auditoria): Supervisor declara período; dashboard usa outros
- **Falta**: Contrato único
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Números diferentes entre copiloto e painel

## Dependências

Nenhuma registrada.

## Critério de aceite

- Hoje/24h/expediente coerentes
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).