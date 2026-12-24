# IA-151 — Conversa → briefing comercial

- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3807 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Conversa → briefing comercial.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Finalidade, público, quantidade, orçamento
- **Existe hoje**: edge `ai-briefing-comercial` (extrai finalidade/público/quantidade/orçamento citados pelo cliente, "não informado" quando ausente — nunca inventa número), hook `useBriefingComercial` e card `BriefingComercialCard` integrados ao `RadarPhase8to15Panel` (sob demanda, mesmo padrão do CV-105/ProductRecommendationCard).
- **Falta**: nada — item autocontido (sem dependência registrada), sem tabela nova.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Vendedor monta briefing à mão

## Dependências

Nenhuma registrada.

## Critério de aceite

- Finalidade, público, quantidade, orçamento
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3807 --> - **Estado**: IMPLEMENTADO (10/12/2026)
