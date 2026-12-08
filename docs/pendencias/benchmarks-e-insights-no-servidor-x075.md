# X075 — Benchmarks e insights no servidor

- **Estado**: ✅ CONCLUÍDO (05/12/2026) — a tela 07 passou a consumir a RPC.
  - `talkx_benchmarks` e `talkx_insights` já existiam no banco desde 16/09 e 11/10/2026; o que faltava era o front consumir.
  - `useTalkXInsights` agora chama `talkx_insights(p_from, p_to)` e traduz as quatro regras do servidor (`best-window` → janela de 2h, `segment-lift` → segmento, `best-template`, `low-clicks`) com a amostra que sustentou cada uma; `estimated_lift_pct` vem do `summary` (nunca "0" quando a RPC devolve nulo).
  - Fallback: se a RPC falhar, a tela mantém o cálculo local (`buildInsights`) em vez de ficar sem recomendações.
  - Regra que a tela não souber traduzir é descartada, não vira cartão sem ação. Tipo `segment` novo no `InsightType` do kit (ícone `Users`).
  - Provas: `useTalkXInsights.test.ts` (2 casos novos, 34 verdes), suíte Talk X inteira (193 arquivos / 1701 testes) verde, `tsc` limpo.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Benchmarks e insights no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkx_benchmarks(p_days…), talkx_insights
- **Existe hoje** (evidência da auditoria): useTalkXInsights.ts calcula no navegador; talkx_insights = 0
- **Falta**: RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Recomendações sem base estatística

## Dependências

X074

## Critério de aceite

- talkx_benchmarks(p_days…), talkx_insights
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).