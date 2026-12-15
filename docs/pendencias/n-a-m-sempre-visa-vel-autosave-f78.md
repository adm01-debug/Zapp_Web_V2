# F78 — N × M sempre visível + autosave

- **Estado**: IMPLEMENTADO (conferido em 18/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

N × M sempre visível + autosave.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem + autosave no servidor
- **Existe hoje** (evidência da auditoria): Contagem (MultiplixComposerDialog.tsx:123); sem autosave
- **Falta**: — (autosave entregue em 18/12/2026; ver Conferência)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Perda de rascunho

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem + autosave no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência de 18/12/2026

Duas sessões de IA entregaram este item em paralelo (PR #4039 inline na tela e PR #3850 com hook próprio).
As duas foram consolidadas aqui, ficando com o melhor de cada uma:

- **Hook próprio** `src/hooks/integrations/useMultiplixDraftAutosave.ts` (da #3850): observa título, texto e conexão, grava depois de `AUTOSAVE_DELAY_MS` (1,5 s) de silêncio e mantém a assinatura do conteúdo para não regravar o que já está no servidor.
- **Flush ao sair** (da #4039): `visibilitychange` → `hidden` grava na hora, sem esperar o debounce — era o momento exato em que o rascunho se perdia.
- **Guardas de rascunho inválido** (da #4039): texto vazio e texto acima do teto da conexão não são autosalvos (gravar apagaria o texto bom e derrubaria prévia/revisão); nada é gravado durante envio/início manual (`enabled`).
- **Grava na mesma ordem do botão manual**: `updateMultiplixDraft` (nome, `message_template`, conexão) e depois `upsertMultiplixTextBlock` — o ENVIO materializa de `multiplix_blocks`.
- **UX**: rodapé da região 03 com `aria-live` — "Salvando…", "Salvo automaticamente · as alterações atualizam este disparo", "Alterações ainda não salvas — salvando em instantes" e, em falha, "Não foi possível salvar automaticamente · use “Atualizar rascunho”"; o caminho manual continua.
- **Revisão**: só é recalculada quando o TEXTO salvo mudou (renomear o disparo não muda o que a pessoa recebe).
- **Contagem N×M**: já existia e não foi tocada.
- **Prova**: `src/hooks/integrations/__tests__/useMultiplixDraftAutosave.test.tsx` (9 casos) e `src/components/multiplix/__tests__/MultiplixView.f78-autosave.test.tsx` (5 casos, na tela) — 14/14 verdes; regressão `src/components/multiplix src/hooks/integrations` → 106 arquivos / 890 testes; `npx tsc -b --force` exit 0; eslint dos arquivos tocados sem erro.
- **Sem DDL**: as RPCs de rascunho e de bloco já existem em produção.