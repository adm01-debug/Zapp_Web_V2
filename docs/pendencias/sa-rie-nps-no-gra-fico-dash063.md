# DASH-063 — Série NPS no gráfico

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3499
  - `SatisfactionMetrics` desenha a série NPS diária (−100 a 100, eixo à direita) no modo "CSAT e NPS", com a mesma janela de dias locais da timeline de CSAT; "Somente CSAT" esconde série e eixo, e só NPS nesse modo mantém o estado vazio.
  - A série usa as respostas já lidas por `useNPSSurveys` (teto de 500): se truncou e a resposta mais antiga lida cai dentro do período, esse dia e os anteriores ficam sem ponto e aparece aviso (se as 500 já cobrem o período, nada é cortado e não há aviso).
  - Fora: série diária exata acima de 500 respostas pede RPC agregada (DDL). Hoje a V2 não envia pesquisa NPS, então em produção a série tende a ficar vazia.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Série NPS no gráfico.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Desenhar NPS no modo "CSAT e NPS"
- **Existe hoje** (evidência da auditoria): Só <Line dataKey="CSAT"> (SatisfactionMetrics.tsx:166); legenda mostra NPS (:173)
- **Falta**: Série NPS
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Gestor escolhe "CSAT e NPS" e vê só CSAT

## Dependências

Nenhuma registrada.

## Critério de aceite

- Desenhar NPS no modo "CSAT e NPS"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3499) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3499
