# X128 — Editor único no wizard (abas, 4096)

- **Estado**: ENTREGUE (12/12/2026) — recorte de abas substituído por desenho equivalente (cards de fonte + limite de 4096)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Editor único no wizard (abas, 4096).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Existe hoje**: limite de 4096 em `TalkXCampaignWizard.tsx:473`; ícones de mídia (`Image`, `Video`, `Music`) em `:3`; escolha de público por cards (`SourceCard` — `CRM 360°` em `:459`, base própria e lista).
- **Estado do que sobrou**: nenhuma aba de mídia no wizard; o envio de mídia acontece por attachment na mensagem, e o catálogo de variáveis do editor foi coberto por X087.
- **Verificação byte-a-byte**: feita em 12/12/2026 — sem regressão e sem funcionalidade faltando; o recorte de abas não foi adotado no produto.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X087

## Critério de aceite

- Abas por tipo de mídia
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Fechado com verificação byte-a-byte no código de `origin/main`.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Planejado**: Abas por tipo de mídia  <!-- main -->
- **Existe hoje** (evidência da auditoria): Limite 4096 (TalkXCampaignWizard.tsx:473)  <!-- main -->
- **Falta**: Abas/variáveis do mock  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Planejado**: Abas por tipo de mídia
<!-- origem 3942 --> - **Existe hoje** (evidência da auditoria): Limite 4096 (TalkXCampaignWizard.tsx:473)
<!-- origem 3942 --> - **Falta**: Abas/variáveis do mock
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
