Task t_66e19a92: [refazer 2] feat(tarefas): cartão do Quadro redesenhado (Urgente, Atrasada, espera, selecionado)
  status:    running
  assignee:  designer
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_66e19a92
  max-retries: 2 (default)
  created:   2026-10-12 10:44 by user
  started:   2026-10-12 22:33

Body:
REFAZER (rodada 2 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: marcado pelo Claude em 12/10: aprovado, mas CONFLITA com a ponta de dia/2026-10-12; segue para retomada por rebase

O QUE CORRIGIR: Traga dia/2026-10-11 atual para o workspace (merge/rebase), resolva o conflito preservando o que já entrou nela, rode o teste do cartão e `zapp-verify full .` e feche de novo.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/redesenhado-cartao-quadro-urgente-atrasa-2610111909ad9f` (commit 761764d91) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 084, Card redesenhado: Checkbox CIRCULAR (D16: só a imagem 05 usa quadrado), título em até 2 linhas, ⋮, pílula de prioridade, contato com avatar pequeno e nome (D18) e linha de prazo, com altura adaptativa.
- Etapa 085, Pílula Urgente ao lado do título: Urgente em destaque junto ao título e a prioridade padrão abaixo (como no card "Enviar orçamento" da imagem 05).
- Etapa 086, Tag "Atrasada": Ícone de alerta + texto no card com prazo vencido, ao lado do prazo em vermelho.
- Etapa 087, Prazo e lembrete no card: "Hoje, 14:00" com calendário e lembrete com sino âmbar; no card em Fazendo/selecionado, os rótulos "Prazo" e "Lembrete" em duas colunas.
- Etapa 088, Descrição curta no card: Até 2 linhas no card em Fazendo e no selecionado.
- Etapa 089, Chip de espera: Em Aguardando, chip com ponto âmbar e o motivo curto, truncado com tooltip; prazo vermelho se atrasado.
- Etapa 090, Card selecionado: Borda primary, fundo primary/10 e alça de arrastar ⠿; seleção e foco sincronizados com o painel de detalhes.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/shared/WorkItemCard.tsx
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
2. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
3. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-12 10:48] default: [jev-entrada] pré-filtro de ação externa: \bmerge\b → RETIDO (pede ação fora do repositório local)
  [2026-10-12 10:50] default: [revisor-entrada] [jev-entrada] claude liberou → designer: Rebase e conflito de um componente visual (WorkItemCard.tsx) e seus testes, tudo no repositório local; não toca ferramental da fábrica, chaves, regras nem nada fora da máquina. Trabalho visual, então perfil designer.

Events (45):
  [2026-10-12 22:51] [run 11621] heartbeat
  [2026-10-12 22:52] [run 11621] heartbeat
  [2026-10-12 22:53] [run 11621] heartbeat
  [2026-10-12 22:54] [run 11621] heartbeat
  [2026-10-12 22:55] [run 11621] heartbeat
  [2026-10-12 22:56] [run 11621] heartbeat
  [2026-10-12 22:57] [run 11621] heartbeat
  [2026-10-12 22:58] [run 11621] heartbeat
  [2026-10-12 22:59] [run 11621] heartbeat
  [2026-10-12 23:00] [run 11621] heartbeat
  [2026-10-12 23:01] [run 11621] heartbeat
  [2026-10-12 23:02] [run 11621] heartbeat
  [2026-10-12 23:03] [run 11621] heartbeat
  [2026-10-12 23:04] [run 11621] heartbeat
  [2026-10-12 23:05] [run 11621] heartbeat
  [2026-10-12 23:06] [run 11621] heartbeat
  [2026-10-12 23:07] [run 11621] heartbeat
  [2026-10-12 23:08] [run 11621] heartbeat
  [2026-10-12 23:09] [run 11621] heartbeat
  [2026-10-12 23:10] [run 11621] heartbeat

Runs (1):
  #11621 running      @designer  active  2026-10-12 22:33
