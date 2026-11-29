Task t_e2520d55: N-132 TalkX abas com dados reais: gate, debounce, estado vazio e ordem
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_e2520d55
  max-retries: 2 (default)
  created:   2026-10-10 10:29 by user
  started:   2026-10-10 15:39
  parents:   t_5dbfef5f

Body:
ESPECIALISTA: iris. Antes de qualquer edição, abra com skill_view: area-front-componentes, armadilhas-iris, design-system-zapp, revisao-de-interface-web, relato-que-passa.

ALVOS EXCLUSIVOS: src/components/talkx/TalkXCampaignRunning.tsx, src/components/talkx/TalkXLiveMonitor.tsx e seus arquivos de teste ao lado. Não tocar em config/README/workflow global nem em arquivo de outro módulo sem justificar no relato.

PASSO 1 — GATE INICIAL (BLOQUEANTE)
- Partir da branch `dia` atual. Trazer os commits da branch v2/n132-talkx-tabs-dados-reais-26101008549be0 (commit ee3f70b4b) com git cherry-pick ANTES de editar, EXCLUINDO supabase/migrations/20261010063000_talkx_campaign_recipients_page.sql (cabeçalho pertence à N-095; não é deste cartão).
- Verificar, com prova arquivo:linha, se a(s) função(ões) de destinatários / painel / linha do tempo usada(s) pelas abas já existe(m) na `dia`.
- Se NÃO existir: fechar o cartão como BLOQUEADO pelo pré-requisito, SEM commit, citando a prova arquivo:linha da ausência. NÃO recriar a função aqui.
- Se existir: prosseguir para as correções 2–5.

PASSO 2 — DEBOUNCE (~300 ms)
Aplicar o debounce ANTES do uso, tanto na queryKey quanto no parâmetro p_search. Hoje cada tecla dispara RPC nova com count(*) + ILIKE sobre o join, e cada página é refeita a cada 15 s.

PASSO 3 — ESTADO VAZIO PRÓPRIO
Quando houver busca/filtro ativo, mostrar texto próprio (ex.: 'Nenhuma mensagem para este filtro/busca.') em vez de 'Nenhum destinatário nesta campanha.'. Reescrever o teste 'busca sem resultado' para DIGITAR um termo de fato, garantir que p_search chega à RPC e que o campo de busca continua visível na tela (hoje o teste não digita nada).

PASSO 4 — ORDEM DA LISTA
Manter 'updated_at desc' (foi trocada para 'created_at asc' sem registro). Se optar por manter a troca, registrar no relato que mudou e por quê.

PASSO 5 — RELATO SEM CONTRADIÇÃO
Eliminar a contradição entre 'migration indispensável criada aqui' e 'a prova da RPC é da N-131'. Deixar explícito de qual cartão vem a função e o que é provado neste cartão.

CRITÉRIO DE PRONTO (prove, não afirme)
- Cada aba (Mensagens, Resultados, Logs) lê sua RPC (destinatários, painel, linha do tempo) e mostra vazio/erro; uso exclusivo de tokens do design-system Zapp; respeita motion-safe.
- Vermelho→verde numa worktree da base: o teste novo FALHA sem a correção e PASSA com ela; citar o log no relato.
- Nada fora do escopo do cartão; commit limpo, sem nenhum arquivo de outro cartão.

RECUSA CERTA (não faça)
(a) commit que pertence a outro cartão; (b) commit quando a correção já existe (fechar sem commit, com prova arquivo:linha); (c) arquivo global que o cartão não cita; (d) arquivo de outro módulo sem explicar no relato por que é indispensável.

ENTREGA
Relato com prova arquivo:linha, log vermelho→verde e commit associado — ou, se o item 1 não estiver satisfeito, cartão BLOQUEADO sem commit, com a prova arquivo:linha da ausência da função. Commit deve conter apenas os arquivos dos Alvos Exclusivos.

Latest summary:
Cartão atribuído ao perfil senior sem `[refazer` no título; pela regra do perfil senior, não posso executar código nesse caso. Renomear/reencaminhar para `[refazer N] ...` se deve ser refazer sênior; também considerar a liberação do workspace preso descrita no comentário anterior da iris.

Comments (30):
  [2026-10-10 10:40] default: [jev-entrada] pré-filtro de ação externa: \bdeploy\b, \bpush\b → RETIDO (pede ação fora do repositório local)
  [2026-10-10 11:14] default: [revisor-entrada] [jev-entrada] claude liberou → senior: O refazer é trabalho de código no repositório local (front, debounce, estado vazio, teste, relato e retirada de uma migration do commit), sem tocar no ferramental da fábrica, em chaves reais nem em ação externa. Envolve RPC paginada e controle de acesso, e a função SECURITY DEFINER depende do cartão dono, então vai para o complexo.
  [2026-10-10 15:01] default: [ciclo] [refazer] redistribuído senior -> iris (especialista da área; fila do senior com 82 prontos). Use as skills receber-revisao-de-codigo e refazer-sem-diff-alheio.
  [2026-10-10 15:45] iris: íris — [refazer 1] N-132: BLOQUEADO pelo pré-requisito (item 1 do refazer). Verifiquei na base do workspace antes de editar.

Base do workspace = dia ATUAL, HEAD `3a74f8908` = `dia/2026-10-10`.

Verificação (comandos e saída):
- `git grep -n "talkx_campaign_recipients_page" -- supabase src` → vazio: a função RPC não existe na dia.
- `git ls-files supabase/migrations | grep -E "recipient|page"` → nenhuma migration `*talkx_campaign_recipients_page*` na dia (a última do Talk X na dia é a `20261006205236`).
- `git merge-base --is-ancestor b954cd422 dia/2026-10-10` → "NOT in dia": a entrega da N-131 (t_a59f33cc, branch `v2/n131-talkx-recipients-pagination-2610101505c844` @ b954cd422) ainda não foi integrada na dia.
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-10` → "NOT in dia": o trabalho anterior do N-132 tampouco.
- A função `talkx_campaign_recipients_page` só existe nas branches `v2/n095-talkx-campaign-recipients-page-*` e `v2/n131-*` (não em nenhuma `dia/`).

O cartão manda literalmente: "Parta da dia atual com a função vinda do cartão dono; se ela ainda não estiver lá, feche como bloqueado pelo pré-requisito, sem recriar a função aqui." A função não está lá. Não posso recriá-la (seria "commit que é de outro cartão") nem trazer o commit da N-131/N-095.

Segundo motivo de ordem: N-131 e N-132 mexem no MESMO arquivo (`src/components/talkx/TalkXCampaignRunning.tsx`). A dia ainda tem a versão pré-N-131 (aba Destinatários inline, sem `TalkXRecipientsTable`); entregar o front do N-132 agora criaria conflito garantido na integração da N-131.

Estado: nada commitado, nenhuma migration recriada, nenhum arquivo editado.
  [2026-10-12 08:19] default: [jev-entrada] COMANDO FIXO (antes: grave o corpo deste cartão em .tmp/cartao.md dentro do WORKSPACE do hermes-tarefa-iniciar):
claude -p "Execute a tarefa do cartao t_e2520d55 descrita em .tmp/cartao.md, trabalhando so neste workspace. Antes de editar, abra a skill de area do cartao (area-* nas suas skills). Corrija TODOS os caminhos do defeito (concorrencia, lista vazia, proxima pagina, erro da segunda escrita). Escreva teste que FALHA sem a correcao e chama o codigo real (SQL roda no banco local, nunca mock). Mexa so nos arquivos do cartao e confira git diff --stat contra o titulo. Antes de terminar, abra autorrevisao-antes-de-fechar. Rode zapp-verify . --rapido. Nao faca push, merge, deploy nem acesse producao." --strict-mcp-config --permission-mode acceptEdits --allowedTools "Read,Edit,Write,Glob,Grep,Bash(bun install:*),Bash(bun run:*),Bash(npx vitest:*),Bash(npx tsc:*),Bash(npx eslint:*),Bash(deno test:*),Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(git add:*),Bash(git commit:*),Bash(zapp-verify:*),Bash(hermes-db-migrar:*)"
  [2026-10-12 16:06] complexo: complexo — reverificação do pré-requisito na dia ATUAL (dia/2026-10-12 @ be097e303), workspace v2/n132-talkx-tabs-dados-reais-2610101540ef1c limpo (nada commitado, nenhum arquivo editado):
- git merge-base --is-ancestor b954cd422 dia/2026-10-12 → NOT in dia: N-131 (t_a59f33cc) segue sem integração.
- git grep talkx_campaign_recipients_page em dia/2026-10-12 (supabase + src) → vazio; nenhuma migration *talkx_campaign_recipients_page* na dia.
- O cartão manda: sem a função na dia, bloquear pelo pré-requisito sem recriá-la aqui. Itens 2–5 (debounce, vazio, ordem, relato) dependem do mesmo front sobre a RPC da N-131 no mesmo arquivo, então entrego zero diff para não gerar conflito na integração da N-131.
  [2026-10-12 16:12] auto-decomposer: Specified — updated body and promoted to todo.
  [2026-10-12 16:13] complexo: BLOQUEADO pelo pré-requisito (3ª verificação, dia/2026-10-12 @ be097e303, sem commit, workspace limpo):

- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → NOT in dia (N-131 pronta em b954cd422 mas não integrada à dia).
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → vazio (função não existe na dia).
- `git ls-tree -r --name-only dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31, sem `20261010062941_talkx_campaign_recipients_page.sql`.
- branch de origem ee3f70b4b (`feat(talkx): abas Mensagens, Resultados e Logs`) → `git merge-base --is-ancestor ee3f70b4b dia/2026-10-12` → NOT in dia.
- N-131 (t_a59f33cc) está `done` com APROVADO do revisor, mas a integração na dia ainda não aconteceu; N-132 não pode começar sem rebase sobre ela.

Prova arquivo:linha da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta em `git ls-tree dia/2026-10-12`; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas. Nenhum código alterado (git status limpo).
  [2026-10-12 16:19] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:20] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:21] complexo: complexo — 5ª verificação na dia ATUAL dia/2026-10-12 @ be097e303 (workspace v2/n132-talkx-tabs-dados-reais-2610101540ef1c limpo, sem commit, nada editado):
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → vazio (0 linhas; função não existe na dia).
- `git ls-tree -r --name-only dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31; sem `20261010062941_talkx_campaign_recipients_page.sql`.
- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → NOT in dia (N-131 t_a59f33cc pronta mas não integrada).
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-12` → NOT in dia.
Prova arquivo:linha da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta em `git ls-tree dia/2026-10-12`; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas. Conforme item 1 do cartão: bloqueio sem recriar a função, sem commit.
  [2026-10-12 16:21] auto-decomposer: Specified — updated body and promoted to todo.
  [2026-10-12 16:23] complexo: complexo — 6ª verificação na dia ATUAL dia/2026-10-12 @ be097e303 (workspace v2/n132-talkx-tabs-dados-reais-2610101540ef1c limpo, sem commit, nada editado, Claude Code NÃO executado de propósito para não recriar função de outro cartão):

- `git rev-parse dia/2026-10-12` → be097e303f7e2efc43d912bb0d8176a44c754f49
- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → exit=1 (N-131 t_a59f33cc pronta mas NÃO integrada à dia)
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-12` → exit=1 (trabalho anterior N-132 tampouco)
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → GREP_EXIT=1, 0 linhas (função não existe na dia)
- `git ls-tree -r --name-only dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31; sem `20261010062941_talkx_campaign_recipients_page.sql`
- `git status --short` → vazio

Prova arquivo:linha da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta em `git ls-tree dia/2026-10-12`; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas (exit 1). Conforme item 1 do cartão: bloqueio sem recriar a função, sem commit. Retomar quando a N-131 integrar na dia (mesmo arquivo TalkXCampaignRunning.tsx — entregar agora geraria conflito na integração da N-131).
  [2026-10-12 16:24] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:25] complexo: complexo — 7ª verificação na dia ATUAL dia/2026-10-12 @ be097e303 (somente leitura em ~/projetos, nada editado, sem commit, Claude Code NÃO executado para não recriar função de outro cartão):
- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → exit=1 (N-131 t_a59f33cc pronta mas NÃO integrada à dia)
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → GREP_EXIT=1, 0 linhas (função não existe na dia)
- `git ls-tree dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31; sem `20261010062941_talkx_campaign_recipients_page.sql`
Prova arquivo:linha da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta em `git ls-tree dia/2026-10-12`; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas. Conforme item 1 do cartão: bloqueio sem recriar a função, sem commit. Retomar quando a N-131 integrar na dia.
  [2026-10-12 16:31] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:34] complexo: complexo — 8ª verificação na dia ATUAL dia/2026-10-12 @ be097e303 (workspace v2/n132-talkx-tabs-dados-reais-2610101540ef1c limpo, sem commit, nada editado, Claude Code NÃO executado para não recriar função de outro cartão):
- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → exit=1 (N-131 t_a59f33cc pronta mas NÃO integrada à dia)
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-12` → exit=1 (trabalho anterior N-132 tampouco)
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → exit=1, 0 linhas (função não existe na dia)
- `git ls-tree -r --name-only dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31; sem `20261010062941_talkx_campaign_recipients_page.sql`
- `git status --short` → vazio
Prova arquivo:linha da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta em `git ls-tree dia/2026-10-12`; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas. Conforme item 1 do cartão: bloqueio sem recriar a função, sem commit. Retomar quando a N-131 integrar na dia.
  [2026-10-12 16:46] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:47] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 16:56] auto-decomposer: Specified — updated body and promoted to todo.
  [2026-10-12 17:33] auto-decomposer: Specified — updated title, body and promoted to todo.
  [2026-10-12 17:34] complexo: complexo — 12ª verificação na dia ATUAL dia/2026-10-12 @ 15929a99c (workspace v2/n132-talkx-tabs-dados-reais-2610101540ef1c limpo, sem commit, nada editado, Claude Code NÃO executado para não recriar função de outro cartão):
- `git merge-base --is-ancestor b954cd422 dia/2026-10-12` → NOT in dia (N-131 t_a59f33cc pronta mas NÃO integrada à dia)
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-12` → NOT in dia
- `git grep -n talkx_campaign_recipients_page dia/2026-10-12 -- supabase src` → 0 linhas (exit 1)
- `git ls-tree dia/2026-10-12 -- supabase/migrations | grep -E recipient|page` → só leases/snapshot/realtime/e38/revoke/replica/v19/F31; sem `20261010062941_talkx_campaign_recipients_page.sql`
- `git status --short` → vazio
Prova da ausência: `supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` não consta na dia; `git grep talkx_campaign_recipients_page` na dia retorna 0 linhas. Conforme item 1: bloqueio sem recriar a função, sem commit. Retomar quando a N-131 integrar na dia.
  [2026-10-12 17:46] auto-decomposer: Specified — updated body and promoted to todo.
  [2026-10-12 22:00] senior: senior — não executei este cartão porque ele chegou para o perfil senior sem `[refazer` no título. Regra do perfil senior: cartão sem `[refazer` no título deve ser comentado e bloqueado, sem abrir edição/código. Observação adicional: o histórico mostra bloqueios repetidos pelo pré-requisito N-131/RPC ausente; se este cartão deve voltar para refazer sênior, renomear para `[refazer N] ...` e destravar somente quando o pré-requisito estiver integrado na `dia`.
  [2026-10-13 07:30] default: UNBLOCK: [claude] reencaminhado ao especialista da área (iris): o senior só executa [refazer N].
  [2026-10-13 07:52] iris: íris — N-132: GATE DO PASSO 1 REPROVADO na `dia` ATUAL. Bloqueio por dependência, sem commit e sem edição (árvore limpa).

BASE: `dia/2026-10-13` (mais recente) = `96dd72dc5f`. Workspace do cartão = `3a74f8908` (base já contém a `dia`; REUSADO da retentativa anterior).

1) A função que as abas do N-132 usam NÃO existe na `dia`:
- `git grep -n "talkx_campaign_recipients_page" dia/2026-10-13 -- supabase src` → exit=1, 0 linhas.
- `git ls-tree -r --name-only dia/2026-10-13 -- supabase/migrations | grep -Ei "recipient|page"` → só leases/snapshot/realtime/e38/revoke/replica_identity/v19/F31/multiplix; NÃO lista `…talkx_campaign_recipients_page.sql`.
- Prova arquivo:linha de ONDE ela existe: `b954cd422:supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql:12` (`CREATE OR REPLACE FUNCTION public.talkx_campaign_recipients_page(...)`), na branch da N-131 (`v2/n131-talkx-recipients-pagination-2610101505c844`), que NÃO está integrada.
- E o front que o cartão manda trazer (ee3f70b4b) chama exatamente essa RPC: `ee3f70b4b:src/components/talkx/TalkXCampaignRunning.tsx:301` → `rpc('talkx_campaign_recipients_page', …)`. Trazê-lo sem a função entrega aba quebrada.

2) A N-131 ainda não está na `dia`:
- `git merge-base --is-ancestor b954cd422 dia/2026-10-13` → exit=1 (não é ancestral).
- `git merge-base --is-ancestor ee3f70b4b dia/2026-10-13` → exit=1 (trabalho anterior do N-132 tampouco).

3) O pré-requisito ainda está em voo (cartões ABERTOS, não é caso de humano decidir):
- `t_5dbfef5f` (workersql, ready) → "[retomar] fix(talkx): corrigir destinatarios com paginacao por cursor e KPIs do servidor (N-131)", que carrega a migration `20261010062941_talkx_campaign_recipients_page.sql`.
- `t_ec29f3a9` (senior, ready) → "[refazer 2] N-131 Talk X: aba Destinatários completa com paginação" (mesmo arquivo `TalkXCampaignRunning.tsx` → também precisa entrar antes para o cherry-pick não conflitar).

AÇÃO: conforme o item 1 do próprio cartão ("se NÃO existir: fechar BLOQUEADO pelo pré-requisito, SEM commit, citando a prova arquivo:linha da ausência") — bloqueio com dependência apontada para `t_5dbfef5f`. Nada editado, nada commitado, nenhuma função/migration recriada aqui. Retomar quando a entrega da N-131 entrar na `dia`.
  [2026-10-13 12:48] default: [supervisor] REINICIAR: O agente repete zapp-verify e tsc, esbarrando em memória, há ~19 min sem mudar o diff, e deixou o teste states em conflito (UU) sem resolver.
ORIENTAÇÃO: Pare de rodar zapp-verify e tsc completos; o gargalo é memória e não valida nada novo. Resolva o conflito em TalkXCampaignRunning.states.test.tsx (git add depois de conferir que não restam marcadores <<<<), mantendo o teste 'busca sem resultado' que digita um termo, confere o p_search na RPC e confirma que o campo de busca segue visível. Valide só com vitest nos testes de TalkXCampaignRunning, TalkXRecipientsTable e TalkXLiveMonitor, incluindo o vermelho→verde numa worktree da base. Confirme com grep arquivo:linha que as RPCs usadas pelas abas existem na `dia`; não consulte o banco de produção. Faça o commit só com os Alvos Exclusivos e escreva o relato: a função vem da N-131 ou N-095, este cartão prova o consumo pelas abas, e a ordem updated_at desc foi mantida (ou registre a troca e o motivo).
Trabalho anterior: branch v2/n132-talkx-tabs-dados-reais-2610101540ef1c em /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/n132-talkx-tabs-dados-reais-2610101540ef1c — aproveite os commits que servirem (git cherry-pick) em vez de refazer.
  [2026-10-13 13:04] iris: **BLOQUEIO DE INFRA (guarda do chat × workspace) — precisa do Joaquim**

Diagnóstico (lido direto do estado da guarda, sem tocar nele):

- `hermes-tarefa-iniciar Zapp_Web_V2 n132-talkx-tabs-dados-reais` devolveu `REUSADO=1` com
  `WORKSPACE=/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/n132-talkx-tabs-dados-reais-2610101540ef1c`.
- Toda chamada de `terminal` com esse `workdir` é recusada pelo hook `pre_tool_call`
  (`hermes-guard.py`): *"o workspace … pertence a OUTRO chat (sessão 20261013…)"*.
- Registro real em `profiles/iris/agent-hooks/state/workspaces.json`:
  `n132-…-2610101540ef1c` → `session: 20261013_115326_ce907c`, `fechado: None`.
  Essa sessão é a execução anterior deste MESMO cartão, interrompida por reclaim (timeout).
  Ou seja: o chat morreu, mas o registro de dono ficou — e o caminho de retomada
  (`REUSADO=1`) reusa exatamente esse workspace, então um chat novo nunca consegue adotá-lo.

O que **não** faço: contornar a guarda (nada de `rm` no symlink `.por-cartao/t_e2520d55`,
`hermes-guard-admin.py`, mexer no `workspaces.json`, `git worktree` manual). A própria guarda
aponta o caminho sancionado, que é do Joaquim.

Remédio (PowerShell, na pasta `%LOCALAPPDATA%\hermes\agent-hooks`):
```
python hermes-guard-admin.py liberar Zapp_Web_V2/n132-talkx-tabs-dados-reais-2610101540ef1c
```
Liberar (não apagar): o workspace tem trabalho em andamento que **não deve ser perdido** —
`2749f87590 fix(talkx): corrigir destinatarios com paginacao por cursor e KPIs do servidor (N-131)`
já cherry-pickado sobre `dia/2026-10-13`, mais a implementação de N-132 em curso
(`src/components/talkx/TalkXCampaignRunning.tsx` modificado e
`src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx` em conflito não resolvido).

Depois de `liberar`, o próximo chat que rodar `hermes-tarefa-iniciar` adota o workspace
(o próprio hook faz a adoção de workspace sem dono) e a retomada de N-132 segue de onde parou.
  [2026-10-13 13:21] senior: senior — não executei este cartão porque ele voltou para o perfil senior sem `[refazer` no título. Regra operacional do perfil senior: cartões sem `[refazer N]` devem ser comentados e bloqueados, sem abrir edição/código. Observação: o histórico também registra bloqueio de infra do workspace anterior preso à sessão morta; se a intenção é retomar como refazer sênior, renomear para `[refazer N] ...` e liberar/adotar o workspace conforme o procedimento já indicado no comentário da iris.
  [2026-10-13 21:16] coordenador: [13/10 coordenador] Estava com perfil errado (senior só faz [refazer]; coordenador não tem a skill sdlc-review). Reatribuído a iris, que é o especialista da área, e desbloqueado.

Events (243):
  [2026-10-13 13:21] [run 12527] blocked {'reason': 'Cartão atribuído ao perfil senior sem `[refazer` no título; pela regra do perfil senior, não posso executar código nesse caso. Renomear/reencaminhar para `[refazer N] ...` se deve ser refazer sênior; também considerar a liberação do workspace preso descrita no comentário anterior da iris.', 'kind': 'needs_input', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-13 21:16] commented {'author': 'coordenador', 'len': 178}
  [2026-10-13 21:16] assigned {'assignee': 'iris', 'from': 'senior'}
  [2026-10-13 21:16] unblocked
  [2026-10-13 21:16] reprioritized {'priority': 5}
  [2026-10-13 21:25] reprioritized {'priority': 9}
  [2026-10-13 21:26] [run 16238] claimed {'lock': 'Joaquim:41912', 'expires': 1791938461, 'run_id': 16238}
  [2026-10-13 21:26] [run 16238] spawned {'pid': 48828, 'started_at': '|179193756177'}
  [2026-10-13 21:26] [run 16238] heartbeat
  [2026-10-13 21:26] [run 16238] heartbeat {'note': 'retomando N-132: workspace adotado, resolvendo estado do cherry-pick + implementação'}
  [2026-10-13 21:27] [run 16238] heartbeat
  [2026-10-13 21:28] [run 16238] heartbeat
  [2026-10-13 21:29] [run 16238] heartbeat
  [2026-10-13 21:30] [run 16238] heartbeat
  [2026-10-13 21:31] [run 16238] heartbeat
  [2026-10-13 21:32] [run 16238] heartbeat
  [2026-10-13 21:33] [run 16238] heartbeat
  [2026-10-13 21:34] [run 16238] heartbeat
  [2026-10-13 21:35] [run 16238] heartbeat
  [2026-10-13 21:36] [run 16238] heartbeat

Runs (19):
  #9783 blocked      @iris  361s  2026-10-10 15:39
        → Pré-requisito não atendido na dia ATUAL (3a74f8908 = dia/2026-10-10): a função `talkx_campaign_recipients_page` não existe na dia (`git grep` vazio; nenhuma mig
  #11158 blocked      @complexo  60s  2026-10-12 16:05
        → Pré-requisito ausente: função talkx_campaign_recipients_page (N-131, t_a59f33cc) segue fora da dia atual (dia/2026-10-12 @ be097e303; grep vazio, commit b954cd4
  #11162 blocked      @complexo  84s  2026-10-12 16:12
        → Pré-requisito ausente na dia/2026-10-12 @ be097e303: N-131 (b954cd422, talkx_campaign_recipients_page) pronta mas não integrada à dia — git grep da função na di
  #11169 blocked      @complexo  36s  2026-10-12 16:19
        → Pré-requisito ausente na dia ATUAL dia/2026-10-12 @ be097e303 (4ª verificação): N-131 (b954cd422) não é ancestral da dia; git grep talkx_campaign_recipients_pag
  #11170 blocked      @complexo  45s  2026-10-12 16:20
        → Pré-requisito ausente na dia ATUAL dia/2026-10-12 @ be097e303 (5ª verificação): função talkx_campaign_recipients_page (N-131 t_a59f33cc @ b954cd422) não existe 
  #11171 blocked      @complexo  115s  2026-10-12 16:22
        → BLOQUEADO item 1: talkx_campaign_recipients_page não existe na dia/2026-10-12 @ be097e303 (git grep exit=1, 0 linhas; migration 20261010062941 ausente no ls-tre
  #11177 blocked      @complexo  56s  2026-10-12 16:24
        → BLOQUEADO item 1 (7ª verificação): talkx_campaign_recipients_page não existe na dia/2026-10-12 @ be097e303 (git grep exit=1, 0 linhas; migration 20261010062941 
  #11180 blocked      @complexo  113s  2026-10-12 16:32
        → BLOQUEADO item 1 (8ª verificação): talkx_campaign_recipients_page não existe na dia/2026-10-12 @ be097e303 (git grep exit=1, 0 linhas; migration 20261010062941 
  #11187 blocked      @complexo  35s  2026-10-12 16:46
        → BLOQUEADO item 1 (9a verificacao, dia/2026-10-12 @ be097e303): talkx_campaign_recipients_page nao existe na dia (git grep exit=1, 0 linhas em supabase+src; migr
  #11188 blocked      @complexo  96s  2026-10-12 16:47
        → BLOQUEADO item 1 (10a verificacao, dia/2026-10-12 @ be097e303): talkx_campaign_recipients_page nao existe na dia (git grep exit=1, 0 linhas em supabase+src; mig
  #11192 blocked      @complexo  57s  2026-10-12 17:00
        → BLOQUEADO item 1 (11a verificacao, dia/2026-10-12 @ 36525f9): talkx_campaign_recipients_page nao existe na dia (git grep exit=1; migration 20261010062941 ausent
  #11211 blocked      @complexo  53s  2026-10-12 17:33
        → N-132 bloqueada: N-131 (t_a59f33cc) pronta mas NÃO integrada à dia/2026-10-12 @15929a99c; função talkx_campaign_recipients_page ausente na dia (git grep 0 linha
  #11218 blocked      @complexo  59s  2026-10-12 17:48
        → Pré-requisito N-132 ausente na dia atual (15929a99c): funcao talkx_campaign_recipients_page nao existe em supabase/src (git grep exit 1), commits b954cd422 (N-1
  #11543 blocked      @senior  30s  2026-10-12 21:59
        → Cartão atribuído ao perfil senior sem `[refazer` no título. Pela regra do perfil senior, não posso executar código nesse caso; renomear para `[refazer N] ...`/r
  #12237 blocked      @iris  706s  2026-10-13 07:40
        → Pré-requisito do Passo 1 (gate) ausente na dia: a RPC `talkx_campaign_recipients_page` não existe em `dia/2026-10-13` (`git grep … → 0 linhas`; não há a migrati
  #12487 reclaimed    @iris  3288s  2026-10-13 11:53
        ! manual_reclaim lock=Joaquim:28972
  #12513 blocked      @iris  991s  2026-10-13 12:48
        → Workspace preso a um chat morto: `hermes-tarefa-iniciar` devolveu REUSADO=1 para .../n132-talkx-tabs-dados-reais-2610101540ef1c, mas o hook hermes-guard.py recu
  #12527 blocked      @senior  31s  2026-10-13 13:21
        → Cartão atribuído ao perfil senior sem `[refazer` no título; pela regra do perfil senior, não posso executar código nesse caso. Renomear/reencaminhar para `[refa
  #16238 running      @iris  active  2026-10-13 21:26
