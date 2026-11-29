Especialista: iris
(executado por worker (design) (design-system-zapp) — o portão de entrada reatribuiu este cartão ao perfil designer)

[refazer 2] — a recusa era o tamanho do diff. Refiz a FORMA da entrega como o supervisor pediu: a faixa dos cartões pai virou commits próprios e o meu trabalho ficou num commit só, o delta das etapas 169, 170 e 171.

## Forma da entrega (medida, não estimada)
- `git log --oneline` da branch: `eae81e202d` (etapa 154 — cabeçalho/menu), `efa6d3c949` (165-166 — modal/título/contato/prioridade), `8f38267e9d` (167-168 — prévia/rodapé/criação), `39468beda2` (MEU delta: 169+170+171).
- Os três primeiros são cherry-pick dos cartões pai, na ordem dos pais, cada um como commit próprio (com os testes deles), exatamente como pedido.
- `git show HEAD | wc -c` → 29279 caracteres é o MEU commit (o delta deste cartão).
- `git diff dia/2026-10-14 -- . | wc -c` → 107537 caracteres é a branch inteira; 87831 deles são os pais (`git diff dia/2026-10-14...8f38267e9d | wc -c`), que não são código meu e não posso cortar sem quebrar o modal.

## O que mudou (delta 39468beda2)
- `NewTaskDialog.tsx` (etapa 169): abaixo de 900px a prévia vira um `Collapsible` real (gatilho com `aria-expanded`, painel embrulhando a MESMA `nt-previa`); em >=900px o gatilho some e a prévia fica fixa na coluna da direita (`min-[900px]:*`). O jsdom não faz layout: o corte de largura é CSS, e o que a prova mede é o comportamento (o acordeão).
- `new-task/NewTaskFooter.tsx` (etapa 169): em telas estreitas (o caso de 360px) o rodapé fica fixo no pé do modal (`max-sm:sticky max-sm:bottom-0`) enquanto o formulário rola.
- `NewTaskDialog.tsx` (etapa 170): fechar com título digitado pede confirmação antes de descartar ("Descartar" / "Continuar editando"); o fechamento legítimo depois do INSERT não pergunta.
- `PriorityChip.tsx` e `PriorityPill.tsx` (etapa 170): Alta é o vermelho (`--destructive-text`) e Média é o âmbar (`--warning-text`); o azul (`primary`) fica só no segmento do controle.
- `QuickAdd.tsx` + `new-task/rascunhoDaCaptura.ts` (etapa 171): o "⋯" (Mais opções) abre o modal já preenchido com o texto da captura; o rascunho é canal de mão única, lido sem consumir (o `StrictMode` roda o render duas vezes) e esvaziado quando o modal fecha.
- Testes: casos 169/170/171 em `__tests__/NewTaskDialog.destino.test.tsx` (reusa o `renderDialog` que já montava o modal real); `movimentoEContraste` e `primitivosCompartilhados` passam a exigir o par de cores novo; `NewTaskDialog.rodape.test.tsx` (etapa 167) e `NewTaskDialog.destino.test.tsx` foram ajustados ao comportamento novo (Cancelar/Esc com título digitado agora confirmam; o modal lê `modalOpen`/`closeModal` do `TasksUiContext`). Nenhum teste foi deletado nem pulado — os testes dos cartões pai seguem na branch e verdes.

## Ponto do revisor ([refazer 2])
- Ponto 1 "diff grande demais; divida em cartões menores ou remova arquivos irrelevantes": atendido pela forma nova — os pais agora são commits próprios e um único delta pequeno deste cartão. Se o portão continuar medindo a BRANCH (pais inclusos) e ainda reprovar, o excedente é herança dos pais e não tem como sair sem remover o próprio código deles: nesse caso o caminho é o que o supervisor indicou — quebrar este cartão em três (169, 170, 171), cada um com seu teste. Peço a decisão do supervisor em vez de insistir no mesmo comando.

## FAIXA DO PAI (declaração obrigatória)
- Pais: `ed76504884` (etapa 154), `b730151fc2` (165-166), `3822a38564` (167-168) — cartões concluídos e NÃO integrados na branch do dia. Trouxe a faixa inteira por cherry-pick, na ordem dos pais, cada um como commit próprio (`eae81e202d`, `efa6d3c949`, `8f38267e9d`).

## Prova
- vermelho antes (a versão do pai do `NewTaskDialog` no lugar da minha): `npx vitest run src/components/tasks/__tests__/NewTaskDialog.destino.test.tsx` → `Tests 3 failed | 4 passed (7)` — 169 (`nt-previa-gatilho` não existe), 170 (`nt-descarte` não existe), 171 (o modal nasce vazio); e `movimentoEContraste`/`primitivosCompartilhados` vermelhos nos contratos de cor antigos.
- verde depois: `npx vitest run src/components/tasks` → `Test Files 36 passed (36); Tests 373 passed | 1 todo (374)`.

## O que NÃO fiz e por quê
- Não mexi no `TasksModule.tsx`/`TasksHeaderMenu.tsx` (etapa 154) no meu delta: eles vêm do commit do pai, sem alteração minha.
- Não toquei em lógica de dados (hooks): só visual e o texto do QuickAdd; a criação otimista das etapas 165-168 veio do pai.
- Não conferi em navegador: o corte de largura é CSS (`min-[900px]:`) e o jsdom não faz layout.
