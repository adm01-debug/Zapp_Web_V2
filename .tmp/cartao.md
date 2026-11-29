Task t_0f94ac34: feat(tarefas): alternador "Agrupar por: Estado | Prazo" no Quadro (opcional, D1)
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_0f94ac34
  max-retries: 2 (default)
  created:   2026-10-11 14:11 by claude
  started:   2026-10-16 11:31
  parents:   t_52e80bd2, t_673c0a22

Body:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 102, Alternador de agrupamento (opcional, D1): "Agrupar por: Estado | Prazo" no Quadro, persistido; arrastar desabilitado com dica no agrupamento por prazo.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/board/
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
2. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
3. zapp-verify . --rapido verde.


Comments (2):
  [2026-10-12 08:39] default: [claude] CORRECAO da instrucao de cherry-pick (vale sobre o corpo do cartao): a branch viva virou dia/2026-10-12 e a faixa 'dia/2026-10-11..<sha>' do corpo agora puxaria o dia inteiro e estouraria o teto de 90k. Use a base do PROPRIO PAI: no JSON da fila do pai (~/hermes-workspaces/.v2-fila/*.json com campo `cartao` = id do pai) leia `base_dia` (ex.: dia/2026-10-11 ou dia/2026-10-12) e rode `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do pai>..<sha do pai>)`. Antes, confira `git merge-base --is-ancestor <sha> HEAD`: se o pai ja esta integrado na sua base, NAO traga nada. O resto do corpo continua valendo.
  [2026-10-16 12:26] iris: Etapa 102 implementada e commitada; o fechamento travou por INFRA, não por código.

Estado (workspace `alternador-agrupar-quadro-prazo-102-2610161132f05f`, branch `v2/alternador-agrupar-quadro-prazo-102-2610161132f05f`):
- Commit único `4032cdf0db` — `feat(tarefas): alternador "Agrupar por: Estado | Prazo" no Quadro (etapa 102)` (3 arquivos, 404+/37-).
- Árvore limpa (`git status --short` vazio).
- Teste próprio: `npx vitest run src/components/tasks/__tests__/quadroAgruparPorPrazo.test.tsx` → 1 file, 8 passed.
- Regressão da área: `npx vitest run src/components/tasks` → 35 files, 373 passed | 1 todo.
- `zapp-verify . --rapido` → VERDE SEM BANCO (db_guard/tipos/lint/migrations OK) na rodada de 11:47; a re-rodada depois do enxugamento (24,9k de diff) NÃO terminou.

Bloqueio: o SSH para o WSL (`localhost:2222`) está fora — `kex_exchange_identification: read: Connection reset by peer`, depois `Connection timed out during banner exchange`, e um `true` simples estourou 30 s. Provavelmente carga do host (rodei verificação em lote/background). Sem terminal não consigo rodar `zapp-verify`/`hermes-tarefa-fechar`.

Falta: re-rodar `zapp-verify . --rapido` e `hermes-tarefa-fechar "feat(tarefas): alternador \"Agrupar por: Estado | Prazo\" no Quadro (etapa 102)" .tmp/relato.md` (relato já escrito em `.tmp/relato.md`).

Events (67):
  [2026-10-16 12:14] [run 19625] heartbeat
  [2026-10-16 12:15] [run 19625] heartbeat
  [2026-10-16 12:16] [run 19625] heartbeat
  [2026-10-16 12:17] [run 19625] heartbeat
  [2026-10-16 12:18] [run 19625] heartbeat
  [2026-10-16 12:19] [run 19625] heartbeat
  [2026-10-16 12:20] [run 19625] heartbeat
  [2026-10-16 12:21] [run 19625] heartbeat
  [2026-10-16 12:22] [run 19625] heartbeat
  [2026-10-16 12:24] [run 19625] heartbeat
  [2026-10-16 12:25] [run 19625] heartbeat
  [2026-10-16 12:26] [run 19625] heartbeat
  [2026-10-16 12:26] commented {'author': 'iris', 'len': 1325}
  [2026-10-16 12:27] [run 19625] heartbeat
  [2026-10-16 12:28] [run 19625] heartbeat
  [2026-10-16 12:29] [run 19625] heartbeat
  [2026-10-16 12:30] [run 19625] heartbeat
  [2026-10-16 12:31] [run 19625] heartbeat
  [2026-10-16 12:32] [run 19625] heartbeat
  [2026-10-16 12:33] [run 19625] heartbeat

Runs (1):
  #19625 running      @iris  active  2026-10-16 11:31
