Task t_f97f8e4b: test(tarefas): integração do Quadro (limite, motivo, arrastar e teclado)
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_f97f8e4b
  max-retries: 2 (default)
  created:   2026-10-11 14:11 by claude
  started:   2026-10-16 11:31
  parents:   t_52e80bd2

Body:
ESPECIALISTA DA ÁREA: workertestes (testes, e2e e regressão visual). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workertestes`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

O QUE FAZER (etapas do plano)
- Etapa 104, Testes do Quadro: Subtítulos, 3/3 e rodapé, tag Atrasada, chip de espera, capturar, menu da coluna e recolher.
- Etapa 105, Testes de arrastar, teclado e acessibilidade: Atualizar `resolveDragEnd`, limite cheio e motivo obrigatório.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
2. zapp-verify . --rapido verde.


Comments (2):
  [2026-10-12 08:40] default: [claude] CORRECAO da instrucao de cherry-pick (vale sobre o corpo do cartao): a branch viva virou dia/2026-10-12 e a faixa 'dia/2026-10-11..<sha>' do corpo agora puxaria o dia inteiro e estouraria o teto de 90k. Use a base do PROPRIO PAI: no JSON da fila do pai (~/hermes-workspaces/.v2-fila/*.json com campo `cartao` = id do pai) leia `base_dia` (ex.: dia/2026-10-11 ou dia/2026-10-12) e rode `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do pai>..<sha do pai>)`. Antes, confira `git merge-base --is-ancestor <sha> HEAD`: se o pai ja esta integrado na sua base, NAO traga nada. O resto do corpo continua valendo.
  [2026-10-16 12:04] workertestes: Lacuna de PRODUÇÃO achada ao provar a etapa 089 (plano, linha 145: "Aguardando: ponto âmbar + motivo") — não é da minha área (teste), então não toquei:

- `src/components/tasks/shared/WorkItemCard.tsx:253-256` — o chip de espera usa o glifo `⏸` na tinta `--warning-text`, e não "ponto âmbar"; o motivo é `truncate` (certo), mas NÃO tem tooltip com o texto completo (o plano pede "truncado com tooltip"). Quem muda produção é o worker das telas.
- No meu diff a lacuna ficou como `it.todo` em `quadroEtapa104TestesDoQuadro.test.tsx` (nenhum teste finge provar o tooltip), e o que existe (âmbar + truncado, dentro do cartão de Aguardando) está provado.

Events (49):
  [2026-10-16 11:56] [run 19626] heartbeat
  [2026-10-16 11:57] [run 19626] heartbeat
  [2026-10-16 11:58] [run 19626] heartbeat
  [2026-10-16 11:59] [run 19626] heartbeat
  [2026-10-16 12:00] [run 19626] heartbeat
  [2026-10-16 12:01] [run 19626] heartbeat
  [2026-10-16 12:02] [run 19626] heartbeat
  [2026-10-16 12:03] [run 19626] heartbeat
  [2026-10-16 12:04] commented {'author': 'workertestes', 'len': 650}
  [2026-10-16 12:04] [run 19626] heartbeat
  [2026-10-16 12:05] [run 19626] heartbeat
  [2026-10-16 12:06] [run 19626] heartbeat
  [2026-10-16 12:07] [run 19626] heartbeat
  [2026-10-16 12:08] [run 19626] heartbeat
  [2026-10-16 12:09] [run 19626] heartbeat
  [2026-10-16 12:10] [run 19626] heartbeat
  [2026-10-16 12:12] [run 19626] heartbeat
  [2026-10-16 12:13] [run 19626] heartbeat
  [2026-10-16 12:14] [run 19626] heartbeat
  [2026-10-16 12:15] [run 19626] heartbeat

Runs (1):
  #19626 running      @workertestes  active  2026-10-16 11:31
