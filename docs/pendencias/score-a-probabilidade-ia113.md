# IA-113 — Score × probabilidade

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3507
  - Churn mostra "índice de risco (0–100, heurístico, não é probabilidade calibrada)", o número sai como `N/100` (sem "%") e "Como é calculado" lista as regras do cálculo local e do servidor (`CHURN_INDEX_METHOD` em `src/components/ai/churnRisk.ts`).
  - Painel de inteligência do contato mostra o churn do CRM como "índice N/100"; o campo `churn_probability` do CRM externo não foi renomeado e o método dele não é documentado (é do CRM).
  - O cálculo do índice não mudou.
  - Churn mostra "índice de risco (0–100, heurístico, não é probabilidade calibrada)", o número sai como `N/100` (sem "%") e "Como é calculado" lista as regras do cálculo local e do servidor (`CHURN_INDEX_METHOD` em `src/components/ai/churnRisk.ts`).
  - Painel de inteligência do contato mostra o churn do CRM como "índice N/100"; o campo `churn_probability` do CRM externo não foi renomeado e o método dele não é documentado (é do CRM).
  - O cálculo do índice não mudou.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Score × probabilidade.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Chamar de índice o que não é calibrado
- **Existe hoje** (evidência da auditoria): Tela diz "maior probabilidade de churn" (ChurnPredictionDashboard.tsx:276)
- **Falta**: Renomear + documentar método
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falsa precisão em decisão comercial

## Dependências

Nenhuma registrada.

## Critério de aceite

- Chamar de índice o que não é calibrado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).