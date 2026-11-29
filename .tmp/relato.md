Especialista: workertestes

## O que mudou e por quê

Nenhum código foi tocado neste refazer 1. O diff continua sendo só o arquivo da entrega anterior (HEAD 25e5d58): `src/components/tasks/__tests__/TasksFilterBar.test.tsx`. Este cartão manda mexer SOMENTE em `.tmp/relato.md`, então só o relato muda aqui.

## Prova

- Suite do arquivo nesta base: `bunx vitest run src/components/tasks/__tests__/TasksFilterBar.test.tsx` → `Test Files 1 failed (1)` / `Tests 3 failed | 5 passed | 1 todo (9)` (`Duration 14.77s`). Os 5 verdes passam; os 3 vermelhos são deriva da base atual (detalhe no Ponto 6), sem maquiar.
- Diff: `git diff --stat dia/2026-10-15...HEAD` → 1 file changed, 330 insertions(+), só o teste acima. Sem produção, sem migration, sem dependência.
- A prova vermelho→verde da entrega anterior (4 mutações revertidas com `git checkout --`) foi feita na base de 12/10 e não é repetida aqui porque o cartão proíbe mexer no código; os números dela ficam no histórico, não afirmo que valem nesta base.

## Pontos do revisor

- Ponto 1 (primeira linha e perfil): corrigido — a primeira linha agora é exatamente `Especialista: workertestes`. Removida a assinatura anterior como senior.
- Ponto 2 (frase falsa): removida a afirmação "Cada it cita a seção 8-bis que protege". Ela não procede: nem todo `it` citava linha da 8-bis (ver mapeamento abaixo). Nada neste relato afirma o que o diff não mostra.
- Ponto 3 (linha exata da tabela da seção 8-bis por elemento; fonte: `PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md`, linhas 514–524):
  - (a) busca com debounce + botão "Limpar": linha 524 — `Filtro é recorte de TELA; KPI e cabeçalho mostram o trabalho real (Fase F)`. O teste prova o recorte (campo muda na hora, lista só depois de 200ms) e que o texto da busca não viaja na URL.
  - (b) dropdown Select de Prioridade: etapa 046 (linha 291) lista "dropdowns" no escopo; a semântica do recorte é a linha 524 (Fase F). O `it` correspondente está entre os 3 vermelhos por deriva (Ponto 6).
  - (c) popover de filtros (Contato): etapa 046 (linha 291) lista "popover de filtros" no escopo; o posicionamento no popover "Filtros" vem da etapa 044 (linha 289: "No Quadro e em telas estreitas, Prioridade e Contato entram no popover Filtros (imagem 05)"); a semântica do recorte é a linha 524. Admito: a 8-bis NÃO tem linha própria para o popover — a linha exata aplicável é a 524. O `it` está entre os 3 vermelhos por deriva (Ponto 6).
  - (d) sincronia com a URL / deep-link: etapa 046 (linha 291) lista "sincronia com a URL" no escopo. Admito: a 8-bis NÃO tem linha própria para URL/deep-link — a linha exata aplicável à semântica é a 524 (o filtro é recorte de TELA; a URL só serializa esse recorte). Os `its` de URL estão entre os 5 verdes.
  - (e) toggle de concluídas + janela de 7 dias: linha 519 — `G-8 Concluídas por 7 dias | KPIs, Lista, Quadro; 30 dias atrás de "Ver até 30 dias"`. O `it` está entre os 3 vermelhos por deriva (Ponto 6).
  - (f) indicador de filtro ativo (botão "Limpar"/X): linha 524 (recorte de TELA; o X indica e remove o recorte). O `it` está entre os 5 verdes.
- Ponto 4 (chip em `it.todo`): o `it.todo` declara que chips de filtro ativo com X não existem no HEAD — a dona do chip e da disposição da barra é a etapa 044 (iris), linha 289 ("Modos à esquerda; busca, Prioridade, Contato e Filtros à direita"). Hoje quem indica e remove o filtro ativo é o botão "Limpar" (X), coberto pelo `it` verde do Ponto 3(f). Trocar o todo pelo caso do chip é trabalho da 044, fora deste cartão.
- Ponto 5 (dropdown D1): corrigido — D1 NÃO é dropdown da barra. D1 é "Quadro padrão por estado; agrupar por prazo entra como alternância opcional" (seção 6, linha 191; etapas 101–102, linhas 360–361). Removida qualquer afirmação ligando D1 aos dropdowns da barra; os dropdowns testados são Prioridade e Contato da etapa 046 (linha 291).
- Ponto 6 (os 3 `its` vermelhos, sem reescrever): NÃO reescrevi nem renomeei nenhum `it`, conforme o cartão. Divergência declarada sem maquiar na base dia/2026-10-15 de hoje: (1) `dropdowns da barra > abre, lista as opções e aplica a prioridade escolhida` — falha em `findByText('Feita')`/lista do Select (deriva do Radix/DOM atual); (2) `popover de filtros (contato) > abre com "Todos os contatos"...` — falha em `findByText('Ligar')` após aplicar o contato; (3) `toggle de concluídas e a janela de 7 dias > alterna a exibição...` — falha em `getByRole('button', { name: 'Ver mais antig...' })` (rodapé do Quadro mudou). A correção desses 3 `its` exige decisão de produto/código (possível contradição entre cúpulas apontada na recusa) e está fora dos meus ARQUIVOS QUE PODE TOCAR — fica para cartão de código, não para este relato.

## O que NÃO fiz e por quê

- Não mexi em código, teste existente, migration, Edge Function ou dependência (o cartão só libera `.tmp/relato.md`).
- Não reescrevi os 3 `its` vermelhos nem renomeei teste (o cartão proíbe; Ponto 6 declara a deriva).
- Não trafeguei dado real nem citei identificador de produção.

## Arquivos (`git diff --name-only dia/2026-10-15...HEAD`, colado do comando)

```
src/components/tasks/__tests__/TasksFilterBar.test.tsx
```
