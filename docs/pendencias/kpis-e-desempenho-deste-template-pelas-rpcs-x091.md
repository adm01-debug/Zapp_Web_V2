# X091 — KPIs e "Desempenho deste template" pelas RPCs

- **Estado**: ✅ CONCLUÍDO — os números vêm do servidor (conferido 05/12/2026).
  - RPCs criadas em `20261117120000_talkx_x091_template_stats_rpcs.sql`: `talkx_template_library_stats(p_days, p_top)` e `talkx_template_stats(template_id, from, to)`.
  - Biblioteca (`TalkXTemplates.tsx:97`, painel do editor `TalkXTemplateEditor.tsx:175`) usa `useTalkXTemplateLibraryStats(30, 3)`; o card "Desempenho deste template" (`TalkXTemplateEditor.tsx:177`) usa `useTalkXTemplateStats(activeTemplateId, dias)` com o período do seletor e comparativo com o período anterior (`previous`). Nenhum KPI é contado a partir de objetos carregados no navegador.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

KPIs e "Desempenho deste template" pelas RPCs.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Fonte no servidor
- **Existe hoje** (evidência da auditoria): KPIs contam objetos carregados
- **Falta**: Hooks
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Números de vitrine

## Dependências

X086

## Critério de aceite

- Fonte no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).