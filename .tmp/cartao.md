Task t_36119648: [refazer 1] feat(inbox): 'carregar mais' na lista de conversas e estados de carregamento
  status:    running
  assignee:  semisenior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_36119648
  max-retries: 2 (default)
  created:   2026-10-14 11:48 by user
  started:   2026-10-15 02:06

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: retirado pelo limpador: quebra os TESTES no empilhamento (src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx); correção em t_2595b6b4

O QUE CORRIGIR: Reproduza a falha com `zapp-verify full .`, corrija e feche de novo.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/inbox-carregar-mais-lista-conversas-2610130356f049` (commit 11cd0490f) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 04 a 16 (auth, admin, inbox, settings, contacts, connections/dashboard) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_04_A_16_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-docs/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
Ver PD-74. A lista não tem controle de paginação nem estado de 'carregando mais'.

O QUE FAZER
1. Rolagem infinita ou botão 'Carregar mais' acessível (teclado, anúncio para leitor de tela), indicador de fim da lista, skeleton só da página nova; tokens do sistema; testes e captura.

ARQUIVOS QUE PODE TOCAR
- src/components/inbox/conversation-list/ConversationListSidebar.tsx
- testes

CRITÉRIO DE PRONTO
1. Lista completa navegável.
2. `zapp-verify . --rapido` verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Latest summary:
SSH do WSL (localhost:2222) fora do ar: terminal e leitura de arquivos falham com timeout, sem acesso ao workspace nem ao ENTREGA.patch/RELATO.md da tentativa anterior. Retomar quando o SSH voltar; nada foi alterado neste run.

Comments (4):
  [2026-10-14 11:51] default: [jev-entrada] pré-filtro de ação externa: \bmerge\b → RETIDO (pede ação fora do repositório local)
  [2026-10-14 11:54] default: [revisor-entrada] [jev-entrada] claude liberou → semisenior: Cartão de refazer: corrigir teste quebrado e entregar paginação 'carregar mais' em ConversationListSidebar.tsx, só no repositório local, sem tocar no ferramental da fábrica, chaves ou guardas.
  [2026-10-15 02:35] semisenior: Refazer 1 executado e provado, mas NÃO commitado/fechado: fábrica congelada.

PONTO 1 (suite mata 0 de N mutantes) — causa raiz + correção, tudo vermelho→verde com código real:
- Causa raiz: o baseline nem carregava a lista. O mock do E2E tinha 1 `.order` e o serviço paginado chama `.select().order().order().limit()` → `query.order is not a function` → lista vazia (`<div />`). Arquivo antigo: `bun x vitest run src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` → `Test Files 1 failed (1); Tests 2 failed (2)` (`Unable to find ... João` / `Maria`). Com baseline vermelho nenhum mutante é medido — daí o "0 de N".
- Correção (1 arquivo): `src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` reescrito em janela de falha exclusiva — 1 bloco `act` (target) + 1 `waitFor` (janela) por teste, seed fora da janela; mock acompanha o contrato (`order/order/limit` + `.or`); teste 1 ganha preservação do SLA aberto; teste 2 ganha janela p/ ausência do fantasma + contagem; teste 3 novo cobre `new` nulo. Produção intacta.
- Verde depois: mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
- Mutantes em `src/hooks/chat/useRealtimeMessages.ts` (restaura byte a byte, `RESTAURO: idêntico`): M-skip MORTO (teste 1), M-replace MORTO (teste 1, via SLA), M-append MORTO (teste 2), M-guard MORTO (teste 3), M-unwire MORTO (teste 1) — todos `1 failed | 2 passed` com o nome do teste no resumo; M-revision SOBREVIVENTE declarado (race com fetch em voo, cabe a teste de hook); M-control SOBREVIVENTE esperado (prova que o corredor distingue).
- Higiene: eslint RC=0; `patch -p1 -R --dry-run` → PATCH-REVERSE-OK.

ONDE ESTÁ: workspace do cartão (scratch) com `ENTREGA.patch` (164 linhas, 1 arquivo, aplica com `patch -p1 --dry-run` → limpo) + `RELATO.md` (1ª linha `Especialista: iris`, Ponto 1, tabela de mutantes, o que NÃO fiz). Cópias de trabalho em `~/t36119648-work/` (repo extraído do commit + logs `mut-*.log` + `prova-mutantes.py`).

POR QUE NÃO FECHEI: `hermes-tarefa-iniciar`/`hermes-tarefa-fechar` recusam com RC=75 (CONGELADO, `MODO_V2` ausente); `git -C <workspace de entrega>` para escrita/apply e as ferramentas de patch são pinadas a outro chat; `git clone/worktree/branch` proibidos pela guarda; não contornei. Sem commit, sem push, sem produção. Para integrar: aplicar ENTREGA.patch sobre `v2/inbox-carregar-mais-lista-conversas-2610130356f049` em `11cd0490f` e commitar o teste + `.tmp/relato.md` (conteúdo = RELATO.md).
  [2026-10-15 14:15] default: UNBLOCK: guarda restaurada (MODO_V2 voltou): retomar a abertura/fechamento do cartao

Events (66):
  [2026-10-16 03:17] [run 19423] heartbeat
  [2026-10-16 03:17] [run 19423] heartbeat {'note': 'retomada pos-descongelamento: SSH WSL indisponivel (timeout :2222), sem acesso ao workspace/ENTREGA.patch; tentando de novo'}
  [2026-10-16 03:17] [run 19423] blocked {'reason': 'SSH do WSL (localhost:2222) fora do ar: terminal e leitura de arquivos falham com timeout, sem acesso ao workspace nem ao ENTREGA.patch/RELATO.md da tentativa anterior. Retomar quando o SSH voltar; nada foi alterado neste run.', 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-16 07:18] unblocked
  [2026-10-16 07:20] reprioritized {'priority': 9}
  [2026-10-16 07:35] [run 19561] claimed {'lock': 'Joaquim:38172', 'expires': 1792147820, 'run_id': 19561}
  [2026-10-16 07:35] [run 19561] spawned {'pid': 672, 'started_at': '|179214692013'}
  [2026-10-16 07:35] [run 19561] heartbeat
  [2026-10-16 07:36] [run 19561] heartbeat
  [2026-10-16 07:37] [run 19561] heartbeat
  [2026-10-16 07:38] [run 19561] heartbeat
  [2026-10-16 07:39] [run 19561] heartbeat
  [2026-10-16 07:40] [run 19561] heartbeat
  [2026-10-16 07:41] [run 19561] heartbeat
  [2026-10-16 07:42] [run 19561] heartbeat
  [2026-10-16 07:43] [run 19561] heartbeat
  [2026-10-16 07:45] [run 19561] heartbeat
  [2026-10-16 07:46] [run 19561] heartbeat
  [2026-10-16 07:47] [run 19561] heartbeat
  [2026-10-16 07:48] [run 19561] heartbeat

Runs (3):
  #18269 blocked      @semisenior  1793s  2026-10-15 02:06
        → Fábrica congelada (RC=75, MODO_V2 ausente): refazer 1 pronto e provado (ENTREGA.patch + RELATO.md no workspace do cartão), mas sem commit/fechar. Falta desconge
  #19423 blocked      @semisenior  137s  2026-10-16 03:15
        → SSH do WSL (localhost:2222) fora do ar: terminal e leitura de arquivos falham com timeout, sem acesso ao workspace nem ao ENTREGA.patch/RELATO.md da tentativa a
  #19561 running      @semisenior  active  2026-10-16 07:35
