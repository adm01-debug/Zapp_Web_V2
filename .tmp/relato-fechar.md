- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 6s;OK db_guard 1s;OK tipos 871s;OK lint 725s;OK migrations 2s

## FATOS MEDIDOS PELO FECHAR (13/10 19:45, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md | 27 ---------------------------
 1 file changed, 27 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — relato = bloqueou; relato sem evidência limpa de verificação

Especialista: vera

## O que mudou e por quê
Nenhuma mudança de código, conforme a instrução do cartão ("se o arquivo não existir na base do seu workspace, feche com o relato dizendo exatamente isso, sem cherry-pick"). A PRÉ-CONDIÇÃO não está satisfeita: nem o arquivo `scripts/db-audit/message-attempts-log.test.sh` nem a RPC/tabela `message_attempts` do cartão t_3403a565 (commit 6370d2607, 11/10) estão na base deste workspace nem em nenhuma branch `dia/*`. Sem o teste e sem a RPC `log_message_attempt` não há o que ligar ao job de db-guard; alterar `.github/workflows/db-guard.yml` agora criaria referência a arquivo/objeto inexistente.
- O único caminho no diff da branch (contra a base do dia) é a remoção de `.tmp/relato.md` do controle de versão — artefato da fábrica que veio versionado na base; a própria ferramenta de fechar mantém `.tmp`/`.devin` fora do commit. Nenhum arquivo de `.github/**`, `scripts/ci/**` ou `scripts/db-audit/**` foi tocado.

## Prova (comandos rodados agora, neste workspace)
- `ls scripts/db-audit/message-attempts-log.test.sh` → `No such file or directory` (rc=2)
- `git grep -n -l "message.attempt" -- scripts .github` → saída vazia (rc=1; nada versionado)
- `git merge-base --is-ancestor 6370d2607 HEAD` → rc=1 (NÃO é ancestral do meu HEAD)
- `git merge-base --is-ancestor 6370d2607 refs/heads/dia/2026-10-13` → rc=1 (não integrado na branch do dia, cujo topo é 453e6b69f9)
- `git ls-tree refs/heads/dia/2026-10-13 scripts/db-audit/ | grep -i message` → só `message-delivery-phase1-*` e `talkx-message-snapshot.test.sh`; nenhum `message-attempts-log.test.sh`

## O que NÃO fiz e por quê
- Não liguei o teste ao db-guard: o teste não existe na base (referenciaria arquivo inexistente).
- Não mexi em `scripts/ci/check-test-inventory.mjs`: a entrada da allowlist veio no próprio 6370d2607, que não está na base.
- Não fiz cherry-pick de 6370d2607: o cartão proíbe expressamente.

## NÃO CONCLUÍ
O critério de pronto (1. o db-guard executa o teste de message_attempts; 2. linha de resultado do teste; 3. zapp-verify verde) não pôde ser cumprido: o teste e a RPC dos quais ele depende não estão na base. Retomar quando `git merge-base --is-ancestor 6370d2607 dia/<hoje>` retornar 0 (t_3403a565 integrado) — aí ligar `.github/workflows/db-guard.yml` no padrão dos vizinhos de `scripts/db-audit/` e conferir a entrada do `check-test-inventory`.
