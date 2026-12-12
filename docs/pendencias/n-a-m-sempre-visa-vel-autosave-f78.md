# F78 — N × M sempre visível + autosave

- **Estado**: IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

N × M sempre visível + autosave.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem + autosave no servidor
- **Existe hoje** (evidência da auditoria): Contagem (MultiplixComposerDialog.tsx:123); sem autosave
- **Falta**: nada — o autosave foi implementado em 12/12/2026 (ver "O que foi feito").
- **Nota histórica**: o diálogo citado pela auditoria (`MultiplixComposerDialog.tsx`) foi removido e absorvido pela tela inline `MultiplixView.tsx` (adjudicação registrada).

## O que foi feito

Autosave do rascunho já salvo, com cadência e falha desenhadas:

- **Hook novo** `src/hooks/integrations/useMultiplixDraftAutosave.ts` — observa título, texto e conexão e grava depois de `AUTOSAVE_DELAY_MS` (1,5 s) de silêncio. Digitar sem parar não gera chamada por tecla; a assinatura do conteúdo evita regravar o que já está no servidor.
- **Grava na mesma ordem do botão manual**: `updateMultiplixDraft` (nome, `message_template`, conexão) e depois `upsertMultiplixTextBlock` — o ENVIO materializa de `multiplix_blocks`, então o texto tem de ir para o bloco, não só para o campo espelho.
- **Só autosalva rascunho existente**: criar disparo continua explícito (mexe em audiência e não se recria sozinha).
- **Nunca compete com envio/início manual**: `enabled = !busy` e trava de concorrência (uma gravação por vez).
- **Falha não entra em laço**: o texto fica na tela, o rodapé mostra o erro e a próxima edição tenta de novo; o botão "Atualizar rascunho" segue como saída manual.
- **Revisão atualizada**: cada gravação bem-sucedida incrementa `reviewVersion`, então aptidão/revisão/prévia refletem o texto salvo.
- **UX**: rodapé da região 03 passa a dizer "Salvando…", "Alterações ainda não salvas — salvando em instantes", "Salvo automaticamente · as alterações atualizam este disparo" ou o erro (`data-testid="multiplix-autosave-estado"`).
- **Integração**: `MultiplixView.tsx` chama o hook após `tituloEfetivo` (o mesmo título que o envio usa) e liga `onBlockSaved`/`onSaved`.

## Evidência de verificação

- `src/hooks/integrations/__tests__/useMultiplixDraftAutosave.test.tsx` — 6 casos: sem rascunho não grava; sem mudança não grava; salva uma vez com título+texto+conexão e grava o bloco; 3 edições rápidas = 1 gravação; `enabled=false` não grava e retoma ao liberar; falha mantém sujo, mostra erro e só tenta de novo na edição seguinte. Rodado: `bun run vitest run src/hooks/integrations/__tests__/useMultiplixDraftAutosave.test.tsx` → 6/6.
- Regressão: `bun run vitest run src/components/multiplix src/hooks/integrations` → 106 arquivos / 885 testes passando.
- `bun run tsc --noEmit -p tsconfig.app.json` limpo; `bun run lint` (ratchet) → novas = 0.
- **Verificação byte-a-byte**: feita na Fase 2 (protocolo anti-regressão §7) — contagem N×M já existia e foi preservada; o autosave reusa as APIs já usadas pelo botão manual (`useMultiplixReview`), sem endpoint novo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Perda de rascunho

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem + autosave no servidor ✓ (contagem preservada; autosave persistindo texto no bloco e título/conexão na tabela)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).