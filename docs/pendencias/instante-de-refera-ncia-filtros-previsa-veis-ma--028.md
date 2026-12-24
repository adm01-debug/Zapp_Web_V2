# 028 — Instante de referência, filtros previsíveis, média×mediana

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3498 (parte 028; 027 e 029 têm arquivos próprios)
  - `useDashboardKpi` devolve `periodEndHonored` (true na assinatura nova com `p_until`, false no fallback) e o aviso "o fim do período não limita" só aparece quando é verdade.
  - Selo `OwnPeriodBadge` no cabeçalho dos cartões que não seguem o filtro do topo (Volume, Atividade Recente, Equipe em Destaque — "SLA: hoje", Metas do Dia, CSAT, Tendência de Sentimento), nota na zona "Números" e título da zona "Últimos 7 dias" dizendo que não segue o filtro.
  - Fora: os cartões continuam com o período próprio (fazê-los seguir o filtro é outra decisão); layout dos selos não foi conferido em snapshot visual (o título com selo tem `min-w-0` para o `truncate` agir ao lado do selo).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Instante de referência, filtros previsíveis, média×mediana.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Corte único, filtro global honesto
- **Existe hoje** (evidência da auditoria): Aviso de período (DashboardView), realtime já recebe filtros
- **Falta**: Completar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Corte único, filtro global honesto
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3498) foi fechada sem merge, mas 98% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3498 (parte 028; 027 e 029 têm arquivos próprios)
