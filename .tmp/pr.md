Especialista: vera

## O que mudou e por quê
Nada de código. A PRÉ-CONDIÇÃO do cartão não está satisfeita: o arquivo
`scripts/db-audit/message-attempts-log.test.sh` e a migration `message_attempts`
do cartão t_3403a565 (commit 6370d2607, 11/10) NÃO estão na base deste workspace
nem em nenhuma branch dia/*. Sem o teste e sem a RPC `log_message_attempt` não há
o que ligar ao job de db-guard. Conforme a instrução do cartão ("se o arquivo não
existir na base do seu workspace, feche com o relato dizendo exatamente isso"),
não fiz cherry-pick nem alterei `.github/workflows/db-guard.yml`.

## Prova (comandos rodados agora, neste workspace)
- `ls scripts/db-audit/message-attempts-log.test.sh` →
  `ls: cannot access 'scripts/db-audit/message-attempts-log.test.sh': No such file or directory`
- `git grep -n -l "message.attempt" -- scripts .github` → saída vazia (nada versionado)
- `git merge-base --is-ancestor 6370d2607 HEAD` → `rc=1` (NÃO é ancestral)
- `git merge-base --is-ancestor 6370d2607 refs/heads/dia/2026-10-13` → `rc=1`
- `git log --oneline -1 6370d2607` →
  `6370d2607e test(ci): registra message-attempts-log.test.sh na allowlist do inventario`
  (o commit existe, mas só na branch ainda não integrada v2/message-attempts-log-2610110930194b)

## O que NÃO fiz e por quê
- Não liguei o teste ao db-guard: o teste não existe na base (faria referência a arquivo inexistente).
- Não mexi em `scripts/ci/check-test-inventory.mjs`: a entrada da allowlist veio no próprio 6370d2607, que não está na base; adicionar aqui sem o teste seria mudança solta.
- Não fiz cherry-pick de 6370d2607: o cartão proíbe expressamente.

## NÃO CONCLUÍ
O critério de pronto (1. db-guard executa o teste de message_attempts) depende de
t_3403a565 integrar na branch do dia. Desbloquear/retomar quando
`git merge-base --is-ancestor 6370d2607 dia/<hoje>` retornar 0.
