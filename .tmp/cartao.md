Task t_d8113024: [refazer 1] feat(teams): ticks coloridos de enviado/entregue/lido no TeamMessageItem
  status:    running
  assignee:  semisenior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_d8113024
  max-retries: 2 (default)
  created:   2026-10-13 08:32 by user
  started:   2026-10-14 22:41

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: O item 1 do cartão pede tooltip "Lido por X, Y" listando quem leu, e o diff não entrega isso: o aria-label diz só "Lido por todos os participantes" e a view expõe apenas read_count e all_read. A captura da UI também não foi gerada. Os arquivos do cartão-pai (migration, hook, workflow) vêm do cherry-pick previsto no cartão e não são motivo de rejeição.

O QUE CORRIGIR: 1) Implementar o tooltip "Lido por X, Y" em TeamMessageItem.tsx, com os nomes de quem leu. Os nomes devem chegar por prop opcional (ex.: readBy?: string[]), preenchida pelo hook ou pela view do cartão-pai se for possível expor os leitores. Se isso exigir mudança fora dos arquivos permitidos, bloquear o cartão dizendo qual arquivo falta, em vez de entregar parcial. O aria-label do grupo deve listar os nomes quando houver. 2) Cobrir o tooltip e o aria-label com nomes em teste que renderiza o componente real, incluindo o caso sem leitores. 3) Fortalecer o teste de cor: hoje ele confere só que a classe do wrapper contém a substring 'text-primary-foreground' ou 'text-info' (na verdade '[&>svg]:text-…'). Afirmar que o svg é filho direto do wrapper, já que o seletor '[&>svg]' só funciona assim. 4) Gerar a captura da UI com os ticks ou, se não houver meio de gerá-la, dizer isso no relato como pendência explícita do critério, sem dá-lo como cumprido.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/ticks-entregue-lido-team-chat-26101306220dd8` (commit ad07fb517) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.

CONTEXTO: auditoria de paridade V3 -> V2 (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-resto/`). A V3 é só REFERÊNCIA (`~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa, exportar/importar/edição em massa, ciclo de vida de negócios, SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Confirme o achado no código ATUAL antes de editar; se já estiver feito, prove no relato.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida — ver PE-69): `TeamMessageItem.tsx` nunca mostra o estado real da mensagem (enviado / entregue / lido).

O QUE FAZER
1. Implementar ticks fiéis ao estado real da mensagem em `src/components/team-chat/TeamMessageItem.tsx`:
   - enviado, entregue e lido, com o tick de 'lido por todos' em cor `info` quando for grupo;
   - nome acessível (aria-label) e tooltip `Lido por X, Y` listando quem leu;
   - sem poluir mensagens de outros (só exibir o estado das mensagens do próprio usuário);
   - texto de interface em pt-BR; nada que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.
2. Atualizar/criar testes dos arquivos que tocar e listá-los no relato.
3. Gerar captura da UI com os ticks.

ARQUIVOS QUE PODE TOCAR
- src/components/team-chat/TeamMessageItem.tsx
- testes correspondentes

CRITÉRIO DE PRONTO
1. Ticks fiéis ao estado (enviado/entregue/lido, cor `info` para lido por todos em grupo, tooltip e nome acessível corretos).
2. `zapp-verify . --rapido` verde, com a linha de resultado no relato.
3. Sem dependência nova; sem migrations neste cartão.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Latest summary:
Ciclo V2 congelado: hermes-tarefa-iniciar e hermes-tarefa-fechar saem com código 75 (CONGELADO presente, MODO_V2 ausente); sem workspace próprio não há como trazer o trabalho anterior nem entregar. Decisão 20261014-224536-eba7-sem-tarefa aguarda operador (reativar modo V2 ou mandar aguardar).

Comments (4):
  [2026-10-13 08:36] default: [jev-entrada] pré-filtro de ação externa: \bmerge\b → RETIDO (pede ação fora do repositório local)
  [2026-10-13 08:39] default: [revisor-entrada] [jev-entrada] claude liberou → senior: O cartão pede apenas corrigir o componente TeamMessageItem.tsx e seus testes no repositório local (tooltip com nomes, aria-label, teste de cor mais forte, captura da UI), sem ação externa, chaves reais nem edição do ferramental da fábrica. O cherry-pick do commit anterior é local e previsto.
  [2026-10-14 22:45] semisenior: BLOQUEIO (semisenior, sem nenhuma escrita): ciclo V2 congelado para novas tarefas. `hermes-tarefa-iniciar` sai com código 75 (CONGELADO presente desde 04/10; MODO_V2 ausente — workspaces V2 de hoje 10:37–10:39 existem, o modo foi desativado depois). Sem workspace próprio não há cherry-pick do trabalho anterior (commit ad07fb517 do ramo v2/ticks-entregue-lido-team-chat-26101306220dd8), nem commit, nem `hermes-tarefa-fechar` (mesmo congelamento). Criar worktree por fora do script seria contornar a guarda (proibido); reusar o workspace do cartão-pai quebraria "um cartão = um workspace". Decisão registrada: 20261014-224536-eba7-sem-tarefa. Restart quando desbloquear: workspace novo + cherry-pick só dos arquivos deste cartão, corrigir R1–R5 ponto a ponto (R1=não mexer; R3=reaproveitar bloco existente; R2=textos para constantes; R4=teste cobrindo a linha 90; R5=assinatura "Especialista: senior (iris)" no topo do relato), teste vermelho-antes/verde-depois, fechar.
  [2026-10-15 14:11] default: UNBLOCK: desbloqueio em lote: estava preso por infra (MODO_V2 ausente na guarda, exit 75), flag reposta em 15/10

Events (64):
  [2026-10-15 19:12] [run 18665] heartbeat
  [2026-10-15 19:13] [run 18665] heartbeat
  [2026-10-15 19:14] [run 18665] heartbeat
  [2026-10-15 19:15] [run 18665] heartbeat
  [2026-10-15 19:16] [run 18665] heartbeat
  [2026-10-15 19:17] [run 18665] heartbeat
  [2026-10-15 19:18] [run 18665] heartbeat
  [2026-10-15 19:19] [run 18665] heartbeat
  [2026-10-15 19:20] [run 18665] heartbeat
  [2026-10-15 19:21] [run 18665] heartbeat
  [2026-10-15 19:22] [run 18665] heartbeat
  [2026-10-15 19:23] [run 18665] heartbeat
  [2026-10-15 19:24] [run 18665] heartbeat
  [2026-10-15 19:26] [run 18665] heartbeat
  [2026-10-15 19:27] [run 18665] heartbeat
  [2026-10-15 19:28] [run 18665] heartbeat
  [2026-10-15 19:29] [run 18665] heartbeat
  [2026-10-15 19:30] [run 18665] heartbeat
  [2026-10-15 19:31] [run 18665] heartbeat
  [2026-10-15 19:32] [run 18665] heartbeat

Runs (2):
  #18066 blocked      @semisenior  285s  2026-10-14 22:41
        → Ciclo V2 congelado: hermes-tarefa-iniciar e hermes-tarefa-fechar saem com código 75 (CONGELADO presente, MODO_V2 ausente); sem workspace próprio não há como tra
  #18665 running      @semisenior  active  2026-10-15 18:47
