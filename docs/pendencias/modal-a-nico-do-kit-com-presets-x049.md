# X049 — Modal único do kit com presets

- **Estado**: ENTREGUE (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Modal único do kit com presets.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Shell + presets do mock
- **Existe hoje**: `kit/dialogs.tsx` (TalkXConfirmDialog) com shell único + `kit/dialogPresets.ts` com `PRESETS_DO_MOCK` (:33), `PRESETS_DO_PRODUTO` (:72) e `DIALOG_PRESETS` (:142).
- **Espera uniforme**: `dialogs.tsx:127` (`pending`), `:130-131` (trava síncrona por ref contra duplo clique) e `:138-140` (`loading = loadingProp || pending` desabilita o botão confirma enquanto o chamador aguarda).
- **Uso real em produção**: `TalkXTemplateEditor.tsx:33,290,425,498,668` (descartar alterações, excluir variante, restaurar versão) e `TalkXTemplates.tsx:28,544-545` (excluir template).
- **Testes**: `kit/__tests__/dialogPresets.test.tsx` cobre todos os `DIALOG_PRESETS`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — presets e espera já existem e são usados; nada pendente.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Confirmações inconsistentes

## Dependências

Nenhuma registrada.

## Critério de aceite

- Shell + presets do mock
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (12/12/2026)
- **Existe hoje**: `kit/dialogs.tsx` (TalkXConfirmDialog) com shell único + `kit/dialogPresets.ts` com `PRESETS_DO_MOCK` (:33), `PRESETS_DO_PRODUTO` (:72) e `DIALOG_PRESETS` (:142).
- **Espera uniforme**: `dialogs.tsx:127` (`pending`), `:130-131` (trava síncrona por ref contra duplo clique) e `:138-140` (`loading = loadingProp || pending` desabilita o botão confirma enquanto o chamador aguarda).
- **Uso real em produção**: `TalkXTemplateEditor.tsx:33,290,425,498,668` (descartar alterações, excluir variante, restaurar versão) e `TalkXTemplates.tsx:28,544-545` (excluir template).
- **Testes**: `kit/__tests__/dialogPresets.test.tsx` cobre todos os `DIALOG_PRESETS`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — presets e espera já existem e são usados; nada pendente.
## Histórico
- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
