# X082 — Painel lateral (3 números, dica do dia)

- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)

## Descrição e origem

Painel lateral (3 números, dica do dia).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rail com números reais
- **Existe hoje** (evidência da auditoria): Ações rápidas/últimas campanhas (TalkXOverview.tsx:391-405)
- **Falta**: 3 números + dica
- **Verificação byte-a-byte**: feita em 12/12/2026 — o rail mostra números reais no `KpiCard` (`TalkXOverview.tsx:636-642`: campanhas, mensagens enviadas, taxa de sucesso, segmentos salvos) e a dica do dia em `:124-128` + `:660` (`TipCard` com `TIPS[tipIndex]`, índice por dia e seta "›" avançando o offset).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Rail sem informação útil

## Dependências

X072–X075

## Critério de aceite

- Rail com números reais
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — números do rail e dica do dia com avanço conferidos (item já estava pronto).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3863 (trata deste item; conferir o estado antes de refazer)
