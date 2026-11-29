Task t_69726cda: feat(db): ciclo da pesquisa de satisfação (convite agendado, resposta 1 a 5, nota)
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_69726cda
  max-retries: 2 (default)
  created:   2026-10-13 08:52 by claude
  started:   2026-10-13 16:35
  children:  t_9fc5dc27, t_a3d49435

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 10 a 12 e 17 a 40 (inbox components, team-chat, security/queues, layout/talkx, email/voice, shared, hooks, integrations, services, lib, backend, infra, testes) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-resto/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

PROBLEMA (evidência conferida)
O ciclo CSAT não fecha na V2. `csat_surveys` tem `rating NOT NULL` e `agent_id NOT NULL` (`types.ts:3190`, `schema-catalog.json:773-779`, migration `20260410103903:26`) e a policy de INSERT exige `agent_id = usuário` (`20260317222757:39-40`): o sistema não consegue gravar o convite nem a nota do cliente (o `submitSurvey` do hook manda `agent_id ?? null`, que viola o NOT NULL). Grep por `csat_responses`, `rpc_claim_csat_due`, `get_csat_stats`, `fn_capture_csat` não acha nada. O cartão `t_edd518c4` (csat-auto-send) foi entregue sem gravar o convite e sem atraso; a revisão do Claude (`~/hermes-workspaces/.v2-fila/26101222104881.json`) listou pendências 'para outro cartão' que não existe. Referência V3: `20260817200000_etapa66_csat_surveys_hardening.sql`, `20260817220001_etapa66_fn_capture_csat_replies.sql`, `20260817210000_etapa66_csat_dispatch_cron.sql`.

O QUE FAZER
1. Migration aditiva em `csat_surveys`: `status` (scheduled, sent, responded, failed), `send_at`, `responded_at`, `conversation_id`, `message_text`; `rating` e `agent_id` ANULÁVEIS; policies compatíveis com o sistema gravando (service_role) e leitura por staff/agente como hoje; RPC `claim_due_csat_surveys(limit)` (service_role, `FOR UPDATE SKIP LOCKED`) e `fn_capture_csat_replies` (mensagem inbound `^[1-5]$` na janela de 72 h casa com o convite enviado e grava a nota na mesma transação; só service_role; com job do pg_cron seguindo o molde do PE-102).
2. Decida e registre quais valores de `consent_status` bloqueiam o convite e como o cooldown conta CONVITES (não encerramentos). Prova no banco local com papéis e `-- Rollback:`.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_csat_pipeline.sql (novo)
- supabase/tests/
- src/integrations/supabase/types.ts

CRITÉRIO DE PRONTO
1. Convite e nota gravados pelo sistema.
2. Resposta 1-5 capturada.
3. Prova com papéis.
4. `zapp-verify . --rapido` verde.


Latest summary:
Ambiente: o marcador ~/.local/libexec/hermes-guard/MODO_V2 sumiu hoje ~10:45, e com CONGELADO presente o `hermes-tarefa-iniciar` devolve CONGELADO (exit 75) — não consigo abrir workspace nem rodar o ciclo V2. Nenhum trabalho foi iniciado; recriar o arquivo de guarda é decisão do Joaquim. Decisão pedida: 20261014-112455-56d5-sem-tarefa. Mesma parede que travou t_cca276de e t_4128d906 hoje.

Comments (2):
  [2026-10-14 11:25] workersql: BLOQUEIO DE AMBIENTE (nada foi iniciado neste cartão).

`hermes-tarefa-iniciar Zapp_Web_V2 csat-ciclo-69726cda` devolve:

    CONGELADO: o modo V1 (push/PR/merge/migration/deploy por tarefa) está suspenso pela Arquitetura V2.
    (exit 75)

Causa: `~/.local/libexec/hermes-guard/CONGELADO` existe (04/10) e o marcador
`~/.local/libexec/hermes-guard/MODO_V2` NÃO existe mais — o diretório do guard tem mtime 2026-10-14 10:45.
É a mesma parede que o supervisor registrou para `t_cca276de` (11:08) e `t_4128d906` (11:18):
não é específico deste cartão, nenhum agente abre workspace/fecha cartão no ciclo V2 enquanto o marcador
estiver ausente.

Estado: nenhum workspace criado (`~/hermes-workspaces/Zapp_Web_V2/*69726cda*` não existe), nenhum arquivo
tocado, nada perdido. Não recriei o `MODO_V2` nem abri workspace à mão — mexer em arquivo de guarda é
decisão do Joaquim.

Decisão pedida: `20261014-112455-56d5-sem-tarefa` (restaurar o MODO_V2). Assim que o marcador voltar,
retomo este cartão do zero.
  [2026-10-15 14:15] default: UNBLOCK: guarda restaurada (MODO_V2 voltou): retomar a abertura/fechamento do cartao

Events (296):
  [2026-10-15 18:39] [run 18634] heartbeat
  [2026-10-15 18:40] [run 18634] heartbeat
  [2026-10-15 18:41] [run 18634] heartbeat
  [2026-10-15 18:42] [run 18634] heartbeat
  [2026-10-15 18:43] [run 18634] heartbeat
  [2026-10-15 18:44] [run 18634] heartbeat
  [2026-10-15 18:45] [run 18634] heartbeat
  [2026-10-15 18:46] [run 18634] heartbeat
  [2026-10-15 18:47] [run 18634] heartbeat
  [2026-10-15 18:48] [run 18634] heartbeat
  [2026-10-15 18:49] [run 18634] heartbeat
  [2026-10-15 18:50] [run 18634] heartbeat
  [2026-10-15 18:51] [run 18634] heartbeat
  [2026-10-15 18:52] [run 18634] heartbeat
  [2026-10-15 18:53] [run 18634] heartbeat
  [2026-10-15 18:54] [run 18634] heartbeat
  [2026-10-15 18:55] [run 18634] heartbeat
  [2026-10-15 18:56] [run 18634] heartbeat
  [2026-10-15 18:57] [run 18634] heartbeat
  [2026-10-15 18:58] [run 18634] heartbeat

Runs (21):
  #12725 rate_limited @workersql  36s  2026-10-13 16:35
        ! pid 652 exited rate-limited (quota wall) — requeued without counting a failure
  #12892 rate_limited @workersql  41s  2026-10-13 16:41
        ! pid 19588 exited rate-limited (quota wall) — requeued without counting a failure
  #13066 rate_limited @workersql  33s  2026-10-13 16:48
        ! pid 41944 exited rate-limited (quota wall) — requeued without counting a failure
  #13256 rate_limited @workersql  34s  2026-10-13 16:54
        ! pid 43588 exited rate-limited (quota wall) — requeued without counting a failure
  #13431 rate_limited @workersql  36s  2026-10-13 16:59
        ! pid 3324 exited rate-limited (quota wall) — requeued without counting a failure
  #13595 rate_limited @workersql  33s  2026-10-13 17:05
        ! pid 33040 exited rate-limited (quota wall) — requeued without counting a failure
  #13788 rate_limited @workersql  23s  2026-10-13 17:12
        ! pid 42944 exited rate-limited (quota wall) — requeued without counting a failure
  #13968 rate_limited @workersql  33s  2026-10-13 17:18
        ! pid 32032 exited rate-limited (quota wall) — requeued without counting a failure
  #14133 rate_limited @workersql  23s  2026-10-13 17:23
        ! pid 37880 exited rate-limited (quota wall) — requeued without counting a failure
  #14317 rate_limited @workersql  35s  2026-10-13 17:29
        ! pid 38980 exited rate-limited (quota wall) — requeued without counting a failure
  #14492 rate_limited @workersql  23s  2026-10-13 17:35
        ! pid 24720 exited rate-limited (quota wall) — requeued without counting a failure
  #14678 rate_limited @workersql  35s  2026-10-13 17:41
        ! pid 11740 exited rate-limited (quota wall) — requeued without counting a failure
  #14852 rate_limited @workersql  22s  2026-10-13 17:47
        ! pid 33024 exited rate-limited (quota wall) — requeued without counting a failure
  #15036 rate_limited @workersql  34s  2026-10-13 17:53
        ! pid 37060 exited rate-limited (quota wall) — requeued without counting a failure
  #15199 rate_limited @workersql  34s  2026-10-13 17:59
        ! pid 33584 exited rate-limited (quota wall) — requeued without counting a failure
  #15374 rate_limited @workersql  83s  2026-10-13 18:04
        ! pid 25896 exited rate-limited (quota wall) — requeued without counting a failure
  #15561 rate_limited @workersql  43s  2026-10-13 18:11
        ! pid 20708 exited rate-limited (quota wall) — requeued without counting a failure
  #15736 rate_limited @workersql  34s  2026-10-13 18:17
        ! pid 30296 exited rate-limited (quota wall) — requeued without counting a failure
  #15916 rate_limited @workersql  38s  2026-10-13 18:23
        ! pid 21584 exited rate-limited (quota wall) — requeued without counting a failure
  #16592 blocked      @workersql  134s  2026-10-14 11:22
        → Ambiente: o marcador ~/.local/libexec/hermes-guard/MODO_V2 sumiu hoje ~10:45, e com CONGELADO presente o `hermes-tarefa-iniciar` devolve CONGELADO (exit 75) — n
  #18634 running      @workersql  active  2026-10-15 18:01
