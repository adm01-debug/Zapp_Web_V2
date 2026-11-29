ESPECIALISTA DA ÁREA: iris. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris` (é o que o revisor confere, mesmo que outro perfil execute este cartão; duas rodadas foram recusadas por isso).
Origem: cartão t_1167fa81 ("feat(tarefas): painel não modal ao lado do quadro (D14), modo expandido e URL") esgotou as duas rodadas de refazer; o trabalho está quase pronto. Este cartão termina a entrega, sem recomeçar.

PONTO DE PARTIDA (obrigatório)
- Traga o trabalho do 2º refazer (t_70ea93c3): branch `v2/painel-nao-modal-d14-26101119233507`, commit `8fea82b4d43c521ea97ab1a95d4a5abfb309e266`. No workspace novo: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..8fea82b4d43c521ea97ab1a95d4a5abfb309e266)` (se a branch do dia mudou de nome, use a atual).
- ATENÇÃO: a recusa foi por TAMANHO do diff (faixa dos pais não integrados). Só comece quando os pais (T03, T05, T11, T16, T21/T22 ou T31–T33, conforme o cartão) estiverem `integrado` na fila: aí traga só a sua fatia e o diff fica pequeno. Se algum pai ainda não estiver integrado, bloqueie dizendo qual.
- Corrija SÓ o que está abaixo. Não reescreva o resto.

O QUE A ÚLTIMA RECUSA PEDIU (texto do revisor, siga item a item)
Motivo: diff de 91967 caracteres é grande demais para revisão completa
Corrigir: Divida a entrega em cartões menores e independentes (cada um com seu teste), ou remova do commit arquivos gerados/irrelevantes.

CRITÉRIO DE PRONTO
1. Primeira linha do relato: `Especialista: iris`.
2. Cada item do "Corrigir" acima resolvido, e o relato responde ponto a ponto, com a numeração da recusa, citando arquivo e nome real de teste.
3. O relato bate com o diff (lista de arquivos e tamanho medido).
4. zapp-verify . --rapido verde.

---
CORREÇÃO DO CLAUDE (vale sobre o corpo acima):
A branch viva virou dia/2026-10-12 e a faixa 'dia/2026-10-11..<sha>' do corpo agora puxaria o dia inteiro e estouraria o teto de 90k. Use a base do PRÓPRIO PAI: no JSON da fila do pai (~/hermes-workspaces/.v2-fila/*.json com campo `cartao` = id do pai) leia `base_dia` e rode `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do pai>..<sha do pai>)`. Antes, confira `git merge-base --is-ancestor <sha> HEAD`: se o pai já está integrado na sua base, NÃO traga nada. O resto do corpo continua valendo.

---
MEDIÇÕES DO COMPLEXO (verificadas por comando neste workspace, base dia/2026-10-12):
- JSON da fila do pai t_70ea93c3 (26101119233507.json): base_dia = dia/2026-10-11, estado = rejeitado.
- `git merge-base --is-ancestor 8fea82b4 HEAD` = NÃO (não integrado) → cherry-pick necessário.
- Faixa dia/2026-10-11..8fea82b4 = 3 commits: 56b032a14 (feat, código+testes), 0747262d5 + 8fea82b4 (só .tmp/relato.md).
- .tmp/ está no .gitignore (commit 177db83c8 "tira .tmp/ do versionamento") → NÃO traga os 2 commits de relato, só o 56b032a14.
- `git show 56b032a14 | wc -c` = 80527 (< teto de 90k). Traga SÓ o 56b032a14: `git cherry-pick --empty=drop 56b032a143ccf2f9c146ef58bf1eb881e28d8d11`.
- ATENÇÃO: `git diff dia/2026-10-11..8fea82b4` NÃO mede a fatia (compara pontas; dá 164862 chars com arquivos do dia que avançou depois, ex. deleções de snooze). A fatia real é `git diff 56b032a14^..56b032a14` = 80527. Foi esse erro de medida que gerou a recusa de "91967".
- DECISÃO DO JOAQUIM 12/10 08:00 (SEGURADOS.md): liberou todos os segurados e mandou para o complexo (prioridade 1); NÃO bloquear por pais não integrados. Este cartão está com prioridade 9: executar, não bloquear.
SITUAÇÃO ATUAL (12/10, após 1ª chamada do Claude Code):
- O cherry-pick do 56b032a14 foi feito pelo complexo (o Bash do Claude não tem permissão para `git cherry-pick` no --allowedTools do comando fixo) e está EM ANDAMENTO (falta o commit para concluir).
- Houve 1 conflito real em `src/components/tasks/shared/PriorityPill.tsx` (add/add): a base do dia tem a versão MAIS NOVA com `role: 'img'` + `aria-label` no modo compacto (correção a11y posterior — `aria-label` em elemento genérico sem papel é ignorado por leitores de tela); o 56b tinha só `aria-label`. DECISÃO: lado HEAD mantido (`git checkout --ours` + `git add` já aplicados). Nenhum código novo escrito.
- 5 arquivos do 56b viraram no-op (a base do dia já contém: ContactAvatar.tsx, StatusPill.tsx, useMyWorkItems.ts, workItem.types.ts, workItemFormat.ts). Resultado: 8 arquivos no staged (1177+/225-), ainda menor que os 80527 medidos.
- FALTA (faça agora): rodar os testes do painel (`npx vitest run` nos testes de WorkItemSheet, inclusive o naoModal), rodar `zapp-verify . --rapido`, escrever `.tmp/relato.md` (primeira linha EXATAMENTE `Especialista: iris`; responder à recusa em 1 ponto numerado citando arquivo e nome real de teste; listar os 8 arquivos e o tamanho medido com `git diff --cached | wc -c`), depois `git add -A` + `git commit` SEM -m (a mensagem do cherry-pick já está preparada — o commit conclui o cherry-pick; NÃO use `git cherry-pick --continue`, fora do seu --allowedTools).
- Skills `area-*` e `autorrevisao-antes-de-fechar` NÃO estão acessíveis no seu ambiente: siga sem elas, sem fingir que as abriu.
- O prompt fala em concorrência/paginação/SQL: não se aplica (cartão é frontend React, recusa só por tamanho do diff). Siga o cartão.
