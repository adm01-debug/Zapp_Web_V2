Task t_f073c25c: [retomar] feat(inbox): reabre conversa encerrada no inbound do contato
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_f073c25c
  max-retries: 2 (default)
  created:   2026-10-14 12:22 by claude
  started:   2026-10-14 15:08

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 14/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'falhou', conflita hoje com dia/2026-10-14.
MOTIVO REGISTRADO: a branch da tarefa andou depois do fechar

O QUE FAZER: CONFLITA com a ponta atual de dia/2026-10-14: traga a ponta atual para o workspace (merge/rebase), resolva os conflitos PRESERVANDO o que já entrou nela. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/ingest-inbound-reabre-conversa-2610111149a58e` (commit ddbe66b32) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workersql`.
Origem: pedido do Joaquim em 11/10/2026 (decisões: Arquivar passa a gravar o estado arquivada em ordem segura, e contadores dos chips pelo mesmo critério da lista) (plano: docs/plans/PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que existe e reaproveite. Se já estiver feito, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Sem migration, sem Edge Function, sem dependência nova. Fique estritamente nos arquivos listados no cartão.

REGRAS DE BANCO: migration ADITIVA em supabase/migrations/ (timestamp posterior ao último), com bloco `-- Rollback:` no topo. Funções: CREATE OR REPLACE sem perder REVOKE/GRANT existentes e com SET search_path onde a função for SECURITY DEFINER. Nenhum dado pessoal (telefone, texto de mensagem) em log ou auditoria. Siga o fluxo de banco do repositório (docs/hermes/FLUXO-HERMES.md, hermes-db-migrar no banco LOCAL com o papel real, db:guard, ledger de migrations). Produção NUNCA: a migration só entra no repositório; quem aplica é o Joaquim na promoção. Teste de permissão/comportamento obrigatório (vermelho antes, verde depois).

PROBLEMA
ADR-005 §3 manda que mensagem inbound de contato reabra a conversa (resolved|archived -> open), mas o corpo vigente de public.ingest_inbound_message (migration 20260905070000, sem edição posterior) não toca contacts.conversation_status. Prova já feita no cartão SL-079 (t_c72856ba, bloqueado esperando decisão do Joaquim; branch v2/sl-079-2610082045bb3a com teste vermelho->verde que pode ser trazido por git cherry-pick): em resolved e em archived a mensagem entra mas o status continua fechado. Decisão do Joaquim (11/10/2026): a migration PODE ser entregue no repositório; produção só na promoção dele. Em produção a flag inbox.status-fsm está ligada. Este cartão destrava o cartão E2 (Arquivar passa a gravar 'archived'): sem a reabertura, cliente que responder numa conversa arquivada ficaria sem aparecer na fila.

O QUE FAZER
1. Confirme no código atual que a lacuna existe (git grep conversation_status nas migrations de ingest_inbound_message). Se já estiver resolvida, escreva a prova em .tmp/relato.md e feche sem commit de código.
2. Crie migration nova com CREATE OR REPLACE de public.ingest_inbound_message: corpo vigente (20260905070000) preservado integralmente + ao final, quando a mensagem inbound do contato foi inserida (não em duplicata/idempotência) e a flag feature_flags 'inbox.status-fsm' estiver enabled, se contacts.conversation_status for 'resolved' ou 'archived', faça UPDATE para 'open' e conversation_status_changed_at = now(). Respeite o gatilho FSM enforce_conversation_status_transition (resolved|archived -> open é permitido; confirme lendo a função no banco local). Não mexa em assigned_to: a conversa reaberta volta para o mesmo responsável.
3. Preserve exatamente REVOKE de PUBLIC/anon/authenticated e GRANT só a service_role; mantenha a assinatura e o retorno (outcome) da função; bloco `-- Rollback:` no topo restaurando o corpo anterior.
4. Prove no banco LOCAL do cartão com o papel real service_role (hermes-db-migrar): resolved + inbound -> open; archived + inbound -> open; open + inbound -> continua open sem alterar changed_at; flag desligada -> status não muda; mensagem duplicada (mesmo external_id) -> não reabre de novo. Deixe isso como teste/script no padrão do repositório (veja como outros cartões de banco guardam a prova, ex.: supabase/tests ou scripts/db-audit).
5. Registre no relato os caminhos de entrada inbound (webhook do WhatsApp e shared/evolution-webhook-messages.ts) para confirmar que todos passam por esta RPC.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<timestamp>_ingest_inbound_message_reabre_conversa.sql (novo)
- arquivo(s) de teste/prova de banco no padrão do repositório (novos)

CRITÉRIO DE PRONTO
1. Mensagem inbound reabre resolved e archived para open com a flag ligada; nada muda com a flag desligada.
2. Prova local com service_role e teste versionado; grants preservados.
3. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Latest summary:
SSH do WSL caiu por completo: terminal, read_file e write_file retornam 'SSH connection to joaquim_ataides@localhost:2222 timed out' (guarda já foi restaurada). Sem host eu não abro workspace, não leio o repo nem fecho o cartão. O trabalho está pronto e preservado no branch v2/ingest-inbound-reabre-conversa-2610111149a58e (migration 20261014160000 + teste, revisão aprovada, FF sobre dia/2026-10-14). Destrava quando o sshd do WSL voltar na 2222.

Comments (5):
  [2026-10-14 15:15] workersql: **Bloqueio de ambiente (não é falha do cartão).** Não consigo abrir workspace nem fechar: o marcador `~/.local/libexec/hermes-guard/MODO_V2` **não existe**.

Evidência (rodado agora, 14/10 15:1x):
- `hermes-tarefa-iniciar Zapp_Web_V2 ingest-inbound-reabre-conversa` → exit 75:
  `CONGELADO: o modo V1 ... está suspenso pela Arquitetura V2. Não tente contornar. ...`
  (o script só libera quando `CONGELADO` existe **E** `MODO_V2` existe — hoje só `CONGELADO` está lá).
- `test -e .../hermes-guard/MODO_V2` → AUSENTE. A pasta `hermes-guard/` teve mtime alterado **hoje às 10:45** (provável remoção acidental do marcador; o pipeline V2 segue vivo: `.v2-fila/` escreveu às 15:02, `v2-revisoes/` às 13:33).
- Pelo mesmo motivo `hermes-tarefa-fechar` sai 75 (mesmo teste no topo do script).
- Reusar o workspace antigo (`ingest-inbound-reabre-conversa-2610111149a58e`) é recusado pela guarda: *"o workspace ... pertence a OUTRO chat (sessão 20261011…)"*.

**Estado real do trabalho (já pronto, verificado só com git de leitura na cópia de referência):**
- Branch `v2/ingest-inbound-reabre-conversa-2610111149a58e`, HEAD `2e09eef8af` — **já rebaseada sobre a ponta atual** `dia/2026-10-14` = `f5885801b1`; `git merge-base --is-ancestor dia/2026-10-14 <branch>` → **FF possível, sem conflito**.
- O defeito ainda existe na ponta do dia (o corpo de `ingest_inbound_message` em dia/2026-10-14 não toca `contacts.conversation_status`); a branch traz a correção:
  - `supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql` (129 linhas, com `-- Rollback (SQL executável...)` completo) — versão `20261014160000` **não colide** com nenhuma migration da ponta do dia;
  - `supabase/tests/ingest_inbound_message_reabre_conversa.sql` (266 linhas).
- Revisão já registrada como aprovada em `.v2-fila/2610111149a58e.json` (`decisao: aprovar`, sha `ddbe66b32`); a integração falhou só porque o branch andou depois do fechar. Agora está limpo.

**O que falta (só o Joaquim/operador destrava):** recriar `~/.local/libexec/hermes-guard/MODO_V2` (o modo V2 *local*, sem push/PR/deploy — não desliga proteção nenhuma). Com o marcador de volta, o retomar precisa apenas de um `hermes-tarefa-fechar` para o integrador reenfileirar; o branch já integra por fast-forward.
  [2026-10-14 20:14] coordenador: Coordenador (triagem sensor blk:t_f073c25c, 14/10 20:14 -03): mantido bloqueado. Conferi agora: MODO_V2 segue ausente e CONGELADO presente em ~/.local/libexec/hermes-guard/, então hermes-tarefa-iniciar/fechar seguem saindo 75 — desbloquear agora só geraria novo crash. A pasta da guarda é protegida a agentes (regra 08/10): a recriação do MODO_V2 (modo V2 local, sem desligar proteção) é do Claude/Joaquim e a causa já está escalada hoje. O trabalho segue preservado no branch v2/ingest-inbound-reabre-conversa-2610111149a58e (FF sobre dia/2026-10-14). Nenhum cartão substituto criado. Especialista: coordenador.
  [2026-10-15 14:15] default: UNBLOCK: guarda restaurada (MODO_V2 voltou): retomar a abertura/fechamento do cartao
  [2026-10-16 03:09] workersql: **Bloqueio de ambiente outra vez (não é falha do cartão).** A guarda voltou (UNBLOCK de 15/10), mas agora o **SSH do WSL caiu por completo**: toda ferramenta de host está retornando `SSH connection to joaquim_ataides@localhost (porta 2222) timed out`.

Evidência (tentado agora, 16/10 ~03:1x):
- `hermes-tarefa-iniciar Zapp_Web_V2 ingest-inbound-reabre-conversa` → timeout (2x)
- `echo alive; uname -a; whoami; pwd` → timeout
- `true` → timeout
- `read_file /home/joaquim_ataides/projetos/Zapp_Web_V2/README.md` → timeout

Sem SSH eu não abro workspace, não leio o repo, não rodo `git`/`hermes-db-migrar`, não fecho. O trabalho do cartão continua preservado e pronto na branch `v2/ingest-inbound-reabre-conversa-2610111149a58e` (HEAD `2e09eef8af`, já rebaseada sobre `dia/2026-10-14` = `f5885801b1`, integra por fast-forward), com a migration `20261014160000_ingest_inbound_message_reabre_conversa.sql` e o teste `supabase/tests/ingest_inbound_message_reabre_conversa.sql`, revisão já aprovada.

**O que falta:** sshd do WSL Ubuntu-24.04 de volta na 2222 (subir o WSL / `service ssh restart` no host). Com o SSH de volta, basta um `hermes-tarefa-fechar` para o integrador reenfileirar.

Especialista: workersql (area-sql-banco).
  [2026-10-16 12:29] workersql: Achado de infra (fora do escopo deste cartão, não corrigido): `zapp-db-local up <workspace>` morre com `ERRO: contêiner do banco não encontrado` quando o nome do workspace tem 28+ caracteres. O CLI do Supabase encurta o SEGUNDO segmento do nome do contêiner (aqui `ingest-inbound-reabre-conver-ingest-inbo-database-...`) e a função `banco()` de `~/.local/bin/zapp-db-local` procura `supabase-$NOME-$NOME-database-`. Reproduzido 3x (workspace `ingest-inbound-reabre-conversa-2610161152e726`, que vira `NOME=ingest-inbound-reabre-conver`). Contorno usado: o caminho normal do repositório, `hermes-db-migrar`, que sobe o banco com `DB_LOCAL=v2-<hex>` do `.hermes-tarefa` (nome curto, funciona). Correção sugerida (de quem cuida da infra): usar `docker ps --filter "name=supabase-$NOME-"` no lugar do prefixo do nome completo. Especialista: workersql.

Events (79):
  [2026-10-16 12:17] [run 19647] heartbeat
  [2026-10-16 12:18] [run 19647] heartbeat
  [2026-10-16 12:19] [run 19647] heartbeat
  [2026-10-16 12:20] [run 19647] heartbeat
  [2026-10-16 12:21] [run 19647] heartbeat
  [2026-10-16 12:22] [run 19647] heartbeat
  [2026-10-16 12:23] [run 19647] heartbeat
  [2026-10-16 12:24] [run 19647] heartbeat
  [2026-10-16 12:25] [run 19647] heartbeat
  [2026-10-16 12:26] [run 19647] heartbeat
  [2026-10-16 12:27] [run 19647] heartbeat
  [2026-10-16 12:28] [run 19647] heartbeat
  [2026-10-16 12:29] commented {'author': 'workersql', 'len': 847}
  [2026-10-16 12:29] [run 19647] heartbeat
  [2026-10-16 12:30] [run 19647] heartbeat
  [2026-10-16 12:31] [run 19647] heartbeat
  [2026-10-16 12:32] [run 19647] heartbeat
  [2026-10-16 12:33] [run 19647] heartbeat
  [2026-10-16 12:34] [run 19647] heartbeat
  [2026-10-16 12:36] [run 19647] heartbeat

Runs (4):
  #17008 blocked      @workersql  398s  2026-10-14 15:08
        → Ambiente travado: o marcador ~/.local/libexec/hermes-guard/MODO_V2 sumiu (pasta do guard modificada hoje 10:45). Sem ele, hermes-tarefa-iniciar e hermes-tarefa-
  #19305 rate_limited @workersql  43s  2026-10-16 02:51
        ! pid 40444 exited rate-limited (quota wall) — requeued without counting a failure
  #19365 blocked      @workersql  154s  2026-10-16 03:07
        → SSH do WSL caiu por completo: terminal, read_file e write_file retornam 'SSH connection to joaquim_ataides@localhost:2222 timed out' (guarda já foi restaurada).
  #19647 running      @workersql  active  2026-10-16 11:52
