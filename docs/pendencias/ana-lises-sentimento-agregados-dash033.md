# DASH-033 — Análises/sentimento agregados

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3499
  - `useAIStats` (janela atual e anterior) e `useAIInsights` passam a ler `conversation_analyses` inteiro via `fetchAllRows` (páginas de 1000, ordem `created_at,id`): total, média, baldes e tendências deixam de travar em 1000.
  - Leitura incompleta (erro numa página ou teto de 100 páginas) faz a consulta falhar; erro na janela anterior também (antes virava "alta de 100%"). Na tela, sem dado carregado, vale o estado de erro do DASH-088 (#3497): `AIStatsWidget` troca os números por "Não foi possível carregar as estatísticas de IA." com "Tentar de novo" e `AIQuickAccess` mostra "—" com "Tentar de novo" nos cards de análises e alertas e no card de insights — nunca 0 como se fosse o total. Falha num refetch, com dado anterior em cache, mantém os números já carregados.
  - Fora: trocar pelo RPC `ai_sentiment_summary` (já em produção) é decisão do dono — muda quem vê (só staff), a janela (dia civil SP) e o `anterior` NULL. Com muitos dados, o refetch de 60 s baixa N páginas por janela.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Análises/sentimento agregados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem completa por período
- **Existe hoje** (evidência da auditoria): useAIStats.ts:71-79 e useAIInsights (useRecentAnalyses.ts:71) leem linhas sem paginação
- **Falta**: RPC agregada
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Total de análises trava em 1.000

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem completa por período
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3499) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3499
