ESPECIALISTA: iris — ANTES DE EDITAR, abra a skill de área do perfil iris e siga-a.

OBJETIVO
Implementar, na tela de Agenda, as etapas 108–111 do plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2). Se o plano não estiver na branch do dia, use `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md`; seções 3, 6 e 8-bis são referência de aceite. Imagens `~/hermes-workspaces/.assets/tarefas/01.png`–`05.png` e `docs/tarefas/ESPECIFICACOES.md` (cartão T01).

PASSO 0 — DEPENDÊNCIA (primeiro)
Este cartão parte de cartões pai que podem estar `done` mas não integrados na branch do dia. Se o que eles criam não existir no workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira, na ordem dos pais: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`. Só bloqueie com conflito insolúvel, indicando o arquivo exato.

PASSO 1 — RECONHECIMENTO OBRIGATÓRIO
Inspecione o código ATUAL em `src/components/tasks/agenda/`. Se alguma etapa já existir, prove no relato (arquivo + linha) e NÃO reescreva. Confirme que os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar — cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts` / `workItemPresets.ts` (cartão T04) estão disponíveis; reuse-os.

PASSO 2 — ETAPAS
- 108 — Faixa de atrasadas: largura total, fundo vermelho suave (token), texto "N tarefas atrasadas" e ação "Ver tarefas ⌄" que expande/colapsa a lista. Substitui o bloco atual de atrasadas.
- 109 — Cabeçalho da semana: título "Próximos 7 dias" com intervalo à direita no formato "11 – 17 de outubro de 2026" e nota "O lembrete avisa você. O prazo marca a entrega."
- 110 — Cartões de dia: sigla (DOM…SÁB), número do dia e pílula "Hoje" no dia atual; dia selecionado com borda primary; navegação por ←/→ (teclado e clique).
- 111 — Pontos com significado: azul = lembrete, âmbar = prazo, vermelho = atrasada; legenda discreta e `aria-label` descritivo por dia, ex. "2 lembretes, 1 prazo".

ARQUIVOS QUE PODE TOCAR
`src/components/tasks/agenda/` e `src/components/tasks/__tests__/` (testes novos ou existentes). NÃO altere `src/components/ui/*`.

REGRAS DE TELA
Somente tokens do sistema (nenhuma cor literal); funcionar em claro, escuro e skins; framer-motion apenas em transform/opacity com `useReducedMotion`; alvos de toque ≥ 40 px; navegação completa por teclado com foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md`: G-5 (sem linguagem natural), G-6 (limites), G-8 (concluídas 7 dias), B13 (uma query só), decisões declaradas. Sem migration, sem Edge Function, sem dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

TDD
Para cada comportamento novo escreva primeiro o teste que falha (vermelho) e depois faça passar (verde). Cubra no mínimo: expansão/colapso da faixa de atrasadas (108); formatação do intervalo "11 – 17 de outubro de 2026" e presença da nota (109); marcação de "Hoje", seleção com borda primary e navegação ←/→ por teclado e clique (110); mapeamento de cor por tipo de ponto e `aria-label` descritivo (111). Liste no relato o nome de cada caso.

CRITÉRIO DE PRONTO
1. Etapas 108–111 implementadas e conferidas contra as imagens 01–05.png e a seção 3 do plano — cite no relato a linha da tabela do plano de cada elemento.
2. Testes unitários PRÓPRIOS deste cartão escritos em TDD (vermelho → verde), com os nomes dos casos listados.
3. `zapp-verify . --rapido` verde.
4. Relato final com: arquivos tocados, evidência de cherry-pick dos pais (se aplicável), nomes dos casos de teste, saída do zapp-verify e qualquer etapa já existente que apenas comprovou (arquivo + linha).