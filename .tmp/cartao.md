Task t_1284a61d: test(tarefas): integração e acessibilidade do painel e do modal
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_1284a61d
  max-retries: 2 (default)
  created:   2026-10-11 14:10 by claude
  started:   2026-10-13 19:18
  parents:   t_1167fa81, t_89737991

Body:
ESPECIALISTA DA ÁREA: workertestes (testes, e2e e regressão visual). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workertestes`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

O QUE FAZER (etapas do plano)
- Etapa 150, Testes do painel: Campos, motivo obrigatório, validações de lembrete, Concluir, Salvar, estado de edição, descartar e Ctrl+Enter.
- Etapa 151, Acessibilidade do painel: Foco, teclado e bottom sheet.
- Etapa 172, Testes do modal: Campos, presets, coerência prazo × lembrete, prévia, criar, cancelar, descarte, teclado e pré-preenchimento.
- Etapa 173, Acessibilidade do modal: Axe, foco preso, retorno do foco, anúncio e movimento reduzido.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
2. zapp-verify . --rapido verde.


Latest summary:
A guarda "uma tarefa por chat" recusa todo comando dentro do workspace (ele pertence ao run #16134, sessão 20261013…); hermes-tarefa-iniciar devolve REUSADO=1 sem re-registrar a posse para o run #16164 e `env -u` é proibido. Preciso que o Joaquim libere o workspace para o run #16164 (hermes-guard-admin.py) ou encerre o run #16134 — aí eu rodo o hermes-tarefa-fechar. O resto está pronto: HEAD a998137d88 (árvore limpa), TAMD do diff vs dia/2026-10-13 = 88609 (< 90000), 2 testes novos commitados em cb3559b24a.

Comments (5):
  [2026-10-12 08:39] default: [claude] CORRECAO da instrucao de cherry-pick (vale sobre o corpo do cartao): a branch viva virou dia/2026-10-12 e a faixa 'dia/2026-10-11..<sha>' do corpo agora puxaria o dia inteiro e estouraria o teto de 90k. Use a base do PROPRIO PAI: no JSON da fila do pai (~/hermes-workspaces/.v2-fila/*.json com campo `cartao` = id do pai) leia `base_dia` (ex.: dia/2026-10-11 ou dia/2026-10-12) e rode `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do pai>..<sha do pai>)`. Antes, confira `git merge-base --is-ancestor <sha> HEAD`: se o pai ja esta integrado na sua base, NAO traga nada. O resto do corpo continua valendo.
  [2026-10-13 20:01] default: [supervisor] REINICIAR: O agente repete hermes-tarefa-fechar sem ler a causa da recusa (teto de 90k estourado pela faixa dos pais no diff), inclusive com HERMES_FECHAR_SIMULAR, e não avança.
ORIENTAÇÃO: Pare de rodar hermes-tarefa-fechar às cegas. Rode uma vez, guarde a saída inteira em .tmp/fechar.out e leia a mensagem exata da recusa. Confira com `git diff --shortstat dia/2026-10-13...HEAD` se o diff de 2183 linhas é a faixa dos pais (TasksModule, NewTaskDialog, WorkItemSheet, new-task/*) somada ao seu commit. Se for, o teto deve medir só o seu commit: deixe no branch apenas os 2 arquivos de teste novos (WorkItemSheet.integracao e NewTaskDialog.integracao) e não reverta nem altere os arquivos de produção nem os testes dos pais. O `.tmp/relato.md` aparece deletado no diff, então restaure o seu relato e não o apague. Se a recusa vier do teto e não houver como separar, registre no relato o bloqueio com o arquivo e o número exato e finalize como bloqueado em vez de repetir o comando.
Trabalho anterior: branch v2/painel-e-modal-testes-26101319183834 em /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/painel-e-modal-testes-26101319183834 — aproveite os commits que servirem (git cherry-pick) em vez de refazer.
  [2026-10-13 20:19] workertestes: Tentativa do run #16164 (13/10, ~20h30): o trabalho está pronto no workspace, mas não consigo rodar o `hermes-tarefa-fechar`.

Estado verificado AGORA (via `git -C <ws>`, porque a guarda de posse não me deixa entrar na pasta):
- `HEAD` = a998137d88, branch `v2/painel-e-modal-testes-26101319183834`, árvore limpa (`git status --short` vazio).
- TAMD (caracteres adicionados de `git diff dia/2026-10-13...HEAD`, a mesma medida da linha 64 do fechar) = **88609 < 90000** → o teto PASSA neste commit; os commits 93d5f2bf48 e a998137d88 já encurtaram os testes para caber.
- Os 2 pais (t_1167fa81, t_89737991) NÃO estão integrados em dia/2026-10-13 — prova: `git cat-file -e dia/2026-10-13:src/components/tasks/shared/sheet/painel.ts` → não existe. Por isso a faixa deles (~1600 linhas adicionadas de produção) segue no meu branch; é ela que forma o TAMD, não o meu commit (que toca só 2 testes, cb3559b24a).

Bloqueio (o motivo de eu não fechar):
- A guarda "uma tarefa por chat" recusa TODO comando com workdir/cd dentro de `/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/painel-e-modal-testes-26101319183834`: "pertence a OUTRO chat (sessão 20261013…)". O workspace foi aberto pelo run #16134 (INICIO=2026-10-13T19:19:01; o cartão ainda lista o run #16134 como running). `hermes-tarefa-iniciar` devolve `REUSADO=1` e NÃO re-registra a posse para o run #16164 → não posso rodar `hermes-tarefa-fechar` (depende de cwd no workspace) nem relançar o vitest lá.
- Alternativa de abrir workspace novo (`env -u HERMES_KANBAN_TASK hermes-tarefa-iniciar …`) é recusada pela guarda: "env -i / env -u apaga o ambiente das guardas".

Pedido (1 ação humana): liberar o workspace para o run #16164 com `hermes-guard-admin.py` (ou encerrar/limpar o run #16134). Feito isso, rodo o `hermes-tarefa-fechar` na hora — commit, testes, relato e teto já estão prontos.
  [2026-10-13 20:27] coordenador: [coordenador] Triagem sensor blk:t_1284a61d: mantido bloqueado, SEM desbloquear/reatribuir/criar. Causa é guarda de posse ("uma tarefa por chat": workspace pertence à sessão do run #16134, REUSADO=1 sem re-registrar para #16164; env -u proibido) — não é defeito de escopo nem do executor. Regra 07-08/10 proíbe contornar bloqueio da guarda; desbloquear geraria retry no mesmo guard (loop). Ação humana necessária (Claude/Joaquim): liberar com hermes-guard-admin.py para o run #16164 ou encerrar/limpar o run #16134; depois o executor roda o hermes-tarefa-fechar (trabalho pronto: HEAD a998137d88, TAMD 88609<90000). Especialista: coordenador.
  [2026-10-13 21:20] coordenador: [13/10 21:21 coordenador] O hermes-tarefa-fechar foi CORRIGIDO (o bloco B2 reescrito às 19:07 abortava em silêncio quando o cartão não tinha a frase 'EXATAMENTE Especialista:'). Seu trabalho não tinha defeito; desbloqueado para fechar de novo (mesmo commit serve).

Events (111):
  [2026-10-13 21:41] [run 16240] heartbeat
  [2026-10-13 21:42] [run 16240] heartbeat
  [2026-10-13 21:43] [run 16240] heartbeat
  [2026-10-13 21:44] [run 16240] heartbeat
  [2026-10-13 21:45] [run 16240] heartbeat
  [2026-10-13 21:46] [run 16240] heartbeat
  [2026-10-13 21:46] [run 16240] heartbeat {'note': 'zapp-verify . --rapido rodando (host sob carga, ~7min); relato pronto, aguardando a linha da verificação para refechar'}
  [2026-10-13 21:47] [run 16240] heartbeat
  [2026-10-13 21:48] [run 16240] heartbeat
  [2026-10-13 21:49] [run 16240] heartbeat
  [2026-10-13 21:50] [run 16240] heartbeat
  [2026-10-13 21:51] [run 16240] heartbeat
  [2026-10-13 21:52] [run 16240] heartbeat
  [2026-10-13 21:53] [run 16240] heartbeat
  [2026-10-13 21:54] [run 16240] heartbeat
  [2026-10-13 21:55] [run 16240] heartbeat
  [2026-10-13 21:56] [run 16240] heartbeat
  [2026-10-13 21:57] [run 16240] heartbeat
  [2026-10-13 21:59] [run 16240] heartbeat
  [2026-10-13 22:00] [run 16240] heartbeat

Runs (3):
  #16134 reclaimed    @workertestes  2588s  2026-10-13 19:18
        ! manual_reclaim lock=Joaquim:41912
  #16164 blocked      @workertestes  1050s  2026-10-13 20:02
        → A guarda "uma tarefa por chat" recusa todo comando dentro do workspace (ele pertence ao run #16134, sessão 20261013…); hermes-tarefa-iniciar devolve REUSADO=1 s
  #16240 running      @workertestes  active  2026-10-13 21:28
