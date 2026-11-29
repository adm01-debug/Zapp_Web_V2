Task t_9ec465de: [retomar] chore(testes): relato com causa raiz, tempos e varredura do RuleValueInput
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_9ec465de
  max-retries: 2 (default)
  created:   2026-10-15 13:55 by claude
  started:   2026-10-15 13:55

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 15/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'falhou', conflita hoje com dia/2026-10-14.
MOTIVO REGISTRADO: a branch da tarefa andou depois do fechar

O QUE FAZER: CONFLITA com a ponta atual de dia/2026-10-14: traga a ponta atual para o workspace (merge/rebase), resolva os conflitos PRESERVANDO o que já entrou nela. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/rulevalueinput-timeout-5s-261013004171a3` (commit fc4ebe63f) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
OBJETIVO: Eliminar a falha intermitente de `src/components/talkx/__tests__/RuleValueInput.test.tsx` > "em breve": Lead score e Risco de churn ficam desabilitados no catálogo. Hoje o teste estoura o timeout padrão de 5 s sob carga (falha "Unable to find role=button name 'Novo segmento'" após ~5,0–5,4 s), deixando a base 96dd72dc5 vermelha e bloqueando ~264 entregas.

CONTEXTO: O teste importa a árvore TalkX inteira, tornando a montagem pesada. A instabilidade é por tempo, não por regra de negócio.

PASSOS:
1. REPRODUZIR: Rode o teste isoladamente várias vezes (um vitest por vez) e sob carga simulada (ex.: `stress-ng` ou múltiplos processos concorrentes) para confirmar que é instável por tempo. Registre os tempos de execução observados.
2. CORRIGIR A CAUSA: Torne a montagem leve/mocada (ex.: mockar dependências pesadas da árvore TalkX) e/ou aumente o timeout do `findByRole` para 15000 ms e o timeout do `it` para 20000 ms. NÃO use `skip`/`only` nem afrouxe a asserção: o teste deve continuar provando que Lead score e Risco de churn ficam desabilitados no catálogo.
3. PROVAR: Execute o teste 3 vezes seguidas com resultado verde e rode `zapp-verify . --rapido` obtendo verde. Anexe a saída dos comandos.
4. VARREDURA: Procure outros testes no mesmo arquivo/pasta com o mesmo risco (render pesado + timeout padrão de 5 s). Liste-os no relato final. Corrija apenas se a mudança for de 1 linha (ex.: ajuste de timeout).

CRITÉRIOS DE ACEITE:
- Teste "em breve" passa consistentemente sob carga (3 execuções verdes seguidas).
- `zapp-verify . --rapido` verde.
- Asserção original intacta (Lead score e Risco de churn desabilitados).
- Relatório final com: causa raiz, mudanças feitas, evidências (logs/tempos) e lista de outros testes com risco similar.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Latest summary:
Backend SSH (WSL, localhost:2222) fora do ar: `hermes-tarefa-iniciar` ficou pendurado 180 s (exit 124, sem saída) e, desde então, toda chamada de terminal falha com `kex_exchange_identification: read: Connection reset by peer` / `Connection to ::1 port 2222 timed out` (12 tentativas seguidas, 255); `read_file` também responde "Terminal environment unavailable". Sem SSH não abro workspace nem inspeciono o repo, então não dá para retomar o cartão. A guarda NÃO é mais o problema (MODO_V2 voltou). Trabalho anterior intacto: branch v2/rulevalueinput-timeout-5s-261013004171a3, commit fc4ebe63f. Ao voltar o SSH: iniciar workspace → cherry-pick fc4ebe63f → conferir se o defeito ainda existe em dia/2026-10-14 → fechar.

Comments (5):
  [2026-10-15 13:58] iris: Guarda: `hermes-tarefa-iniciar` recusou com exit 75 nesta sessão — não consigo abrir workspace e, sem workspace, não posso retomar o cartão.

Evidência (rodado agora):
- `hermes-tarefa-iniciar Zapp_Web_V2 rulevalueinput-timeout-5s` (workdir `/home/joaquim_ataides/projetos/Zapp_Web_V2`) → exit 75, stderr: "CONGELADO: o modo V1 ... está suspenso pela Arquitetura V2 ... Estacione ... e pare."
- Causa: o marcador `/home/joaquim_ataides/.local/libexec/hermes-guard/MODO_V2` **não existe** (confirmado com `test -e` e `ls -b` no diretório da guarda). Com `CONGELADO` presente e `MODO_V2` ausente, os scripts `hermes-tarefa-iniciar`, `hermes-tarefa-fechar`, `hermes-db-migrar`, `hermes-tarefa-mergear` e `hermes-edge-deploy` saem 75 na primeira linha (linhas 5-10 do iniciar).
- O último workspace de Zapp_Web_V2 criado é de 14/10 09:26; nenhum depois de 14/10 10:45 (mtime do diretório da guarda), ou seja, a fábrica está sem abrir workspace desde então.
- Contexto no próprio repositório de arquitetura: `~/arquitetura-v2/propostas/2026-10-15-1230-...md` e `...-0930-...md` registram que os timers (integrador, portão, revisor, entrada, especialistas, balanceador) estão parados desde 14/10 19:03-19:08 e que falta o dono confirmar a pausa. Existe `~/arquitetura-v2/melhorias-14out/desbloquear-guarda.py`, que só destrava os cartões presos quando o `MODO_V2` voltar.

Não contornei a guarda (criar o `MODO_V2` é justamente o que a guarda proíbe e o que o desbloqueador em lote espera que o dono/Claude restaure). O trabalho anterior continua intacto no branch `v2/rulevalueinput-timeout-5s-261013004171a3` (fc4ebe63f), pronto para retomada quando a pausa for levantada.
  [2026-10-15 14:01] coordenador: Sensor triado (coordenador): mantido bloqueado — infra/config (MODO_V2 ausente, CONGELADO presente, exit 75; reposição é do Claude/Joaquim, guarda proíbe agentes). Sem unblock, sem substituto. Trabalho anterior intacto no branch v2/rulevalueinput-timeout-5s-261013004171a3 (fc4ebe63f). Especialista: coordenador
  [2026-10-15 14:13] coordenador: Coordenador: infra que te bloqueava foi reposta — `MODO_V2` presente desde 15/10 14:07 (verificado agora com `ls -l` na guarda; `CONGELADO` segue presente, ciclo local). O `hermes-tarefa-iniciar` deve voltar a abrir workspace; na próxima tentativa, se ainda sair exit 75, cole o stderr novo. Trabalho anterior intacto no branch `v2/rulevalueinput-timeout-5s-261013004171a3` (fc4ebe63f). Não contornei a guarda nem mexi no cartão — sigo sem unblock tool; dispatcher/humano destrava. Especialista: coordenador
  [2026-10-15 14:16] default: UNBLOCK: guarda restaurada (MODO_V2 voltou): retomar a abertura/fechamento do cartao
  [2026-10-16 03:10] iris: Backend SSH (WSL) caiu no meio da retomada — não é mais a guarda (MODO_V2 já voltou; o `UNBLOCK` do `default` procede).

Evidência (desta sessão, rodado agora):
- `hermes-tarefa-iniciar Zapp_Web_V2 rulevalueinput-timeout-5s` (workdir `/home/joaquim_ataides/projetos/Zapp_Web_V2`, timeout=180) → exit 124 (sem saída; o comando não retornou). Não deu para ver a linha `WORKSPACE=...`.
- Depois disso, TODA chamada de terminal falha no SSH: alternando `kex_exchange_identification: read: Connection reset by peer` / `Connection reset by ::1 port 2222`, `Connection timed out during banner exchange` e `Connection to ::1 port 2222 timed out` (11 tentativas seguidas, 255). O `read_file` também: "Terminal environment unavailable: could not stat .../package.json".
- Um único `echo alive` passou logo no início e depois o backend caiu de vez — ou seja, o host WSL responde de forma intermitente.

Hipótese: o WSL está sob carga/sshdd reiniciando (o `hermes-tarefa-iniciar` que ficou 180 s pendurado pode ter disparado fetch/instalação pesada). Não há como confirmar sem o terminal.

Não consigo abrir workspace nem inspecionar o repositório sem SSH. Trabalho anterior segue intacto no branch `v2/rulevalueinput-timeout-5s-261013004171a3` (commit fc4ebe63f). Aguardo o backend SSH voltar para retomar (iniciar → cherry-pick fc4ebe63f → conferir conflito com dia/2026-10-14 → fechar).

Events (97):
  [2026-10-16 13:16] [run 19665] heartbeat
  [2026-10-16 13:17] [run 19665] heartbeat
  [2026-10-16 13:18] [run 19665] heartbeat
  [2026-10-16 13:19] [run 19665] heartbeat
  [2026-10-16 13:20] [run 19665] heartbeat
  [2026-10-16 13:21] [run 19665] heartbeat
  [2026-10-16 13:23] [run 19665] heartbeat
  [2026-10-16 13:23] [run 19665] heartbeat {'note': 'SSH/WSL temporariamente sem resposta (load ~221); fechar rodando em background, aguardando reconectar'}
  [2026-10-16 13:24] [run 19665] heartbeat
  [2026-10-16 13:25] [run 19665] heartbeat
  [2026-10-16 13:26] [run 19665] heartbeat
  [2026-10-16 13:27] [run 19665] heartbeat
  [2026-10-16 13:28] [run 19665] heartbeat
  [2026-10-16 13:29] [run 19665] heartbeat
  [2026-10-16 13:30] [run 19665] heartbeat
  [2026-10-16 13:31] [run 19665] heartbeat
  [2026-10-16 13:32] [run 19665] heartbeat
  [2026-10-16 13:33] [run 19665] heartbeat
  [2026-10-16 13:34] [run 19665] heartbeat
  [2026-10-16 13:35] [run 19665] heartbeat

Runs (3):
  #18407 blocked      @iris  168s  2026-10-15 13:55
        → hermes-guard: marcador MODO_V2 ausente + CONGELADO presente → `hermes-tarefa-iniciar` sai exit 75 ("CONGELADO ... Estacione ... e pare") e não abre workspace; s
  #19325 blocked      @iris  1145s  2026-10-16 02:52
        → Backend SSH (WSL, localhost:2222) fora do ar: `hermes-tarefa-iniciar` ficou pendurado 180 s (exit 124, sem saída) e, desde então, toda chamada de terminal falha
  #19665 running      @iris  active  2026-10-16 12:36
