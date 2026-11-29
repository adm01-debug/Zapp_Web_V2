Task t_fad10863: ci(db-guard): executar o teste de banco do message_attempts no db-guard
  status:    running
  assignee:  vera
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_fad10863
  max-retries: 2 (default)
  created:   2026-10-13 18:26 by claude
  started:   2026-10-13 19:09

Body:
ESPECIALISTA DA ÁREA: vera (CI e verificação). Comece o relato com `Especialista: vera`.
(A PRIMEIRA LINHA do relato deve ser EXATAMENTE `Especialista: vera`, conforme o cartão.)

Origem: auditoria de 13/10/2026 do chat de paridade V3 -> V2. O relato do M2 (message-delivery registra tentativas) citava um cartão `t_d8069ecf` "para ligar o teste de banco ao CI" que NUNCA foi criado. Regras do dono: nenhuma informação sai do sistema; sem etiquetas.

PRÉ-CONDIÇÃO (não improvise): o arquivo `scripts/db-audit/message-attempts-log.test.sh` e a migration `message_attempts` vêm do cartão t_3403a565 (branch v2/message-attempts-log-2610110930194b, aprovada em 11/10 e ainda NÃO integrada em nenhuma branch dia/*). Se o arquivo não existir na base do seu workspace, feche com o relato dizendo exatamente isso (prova: `ls` e `git merge-base --is-ancestor 6370d2607 HEAD`), sem cherry-pick.

PROBLEMA
O teste `scripts/db-audit/message-attempts-log.test.sh` usa `docker exec ... psql` e prova o contrato e as permissões da RPC `log_message_attempt`. Ele não é executado por nenhum workflow (`.github/workflows/db-guard.yml`), então uma regressão de permissão na RPC passaria despercebida.

O QUE FAZER
1. Ligar o teste ao job de db-guard no mesmo padrão dos demais testes de scripts/db-audit (veja como os vizinhos são chamados e qual banco usam), sem segredo novo.
2. Garantir que o `check-test-inventory` conheça o arquivo (a allowlist veio do pai: confira, não duplique).
3. Provar com uma execução local do teste (linha de resultado no relato) e com o teste falhando quando a proteção da RPC é removida num experimento descartável.

ARQUIVOS QUE PODE TOCAR
- .github/workflows/db-guard.yml
- scripts/ci/check-test-inventory.mjs (somente se faltar a entrada)
- scripts/db-audit/ (somente para ajustar a chamada)

CRITÉRIO DE PRONTO
1. O db-guard executa o teste de message_attempts.
2. Relato com o comando rodado e a linha de resultado.
3. Verificação do repositório verde (zapp-verify --rapido).


Latest summary:
Aguarda t_3403a565 integrar (tabela message_attempts e o teste db-audit ainda não estão em nenhuma branch dia/*). Desbloquear quando git merge-base --is-ancestor 6370d2607 dia/<hoje> der 0.

Comments (1):
  [2026-10-13 18:27] default: BLOCKED: Aguarda t_3403a565 integrar (tabela message_attempts e o teste db-audit ainda não estão em nenhuma branch dia/*). Desbloquear quando git merge-base --is-ancestor 6370d2607 dia/<hoje> der 0.

Events (10):
  [2026-10-13 18:26] created {'assignee': 'vera', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-13 18:27] commented {'author': 'default', 'len': 198}
  [2026-10-13 18:27] [run 16053] blocked {'reason': 'Aguarda t_3403a565 integrar (tabela message_attempts e o teste db-audit ainda não estão em nenhuma branch dia/*). Desbloquear quando git merge-base --is-ancestor 6370d2607 dia/<hoje> der 0.', 'kind': None, 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-13 18:28] reprioritized {'priority': 9}
  [2026-10-13 18:35] unblocked
  [2026-10-13 19:09] [run 16120] claimed {'lock': 'Joaquim:41912', 'expires': 1791930259, 'run_id': 16120}
  [2026-10-13 19:09] [run 16120] spawned {'pid': 40088, 'started_at': '|179192935975'}
  [2026-10-13 19:09] [run 16120] heartbeat
  [2026-10-13 19:10] [run 16120] heartbeat
  [2026-10-13 19:11] [run 16120] heartbeat

Runs (2):
  #16053 blocked      @vera  0s  2026-10-13 18:27
        → Aguarda t_3403a565 integrar (tabela message_attempts e o teste db-audit ainda não estão em nenhuma branch dia/*). Desbloquear quando git merge-base --is-ancesto
  #16120 running      @vera  active  2026-10-13 19:09
