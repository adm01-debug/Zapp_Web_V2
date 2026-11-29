Especialista: edgar (area-edge-api)

# t_ee18ced3 — Relato final, suíte de edge e evidências de aceite

## Veredito
NÃO é possível fechar o aceite do cartão t_6ce3802a. O trabalho que este cartão
deveria validar (leque de tentativas de envio em `message-delivery`) NÃO existe
no estado atual da base, e as dependências deste cartão (tarefas 1 e 2) estão
bloqueadas. Nenhum commit de código foi entregue aqui — só relato + verificação.

## Precondição do cartão (violada)
O corpo diz "Depende das tarefas 1 e 2 concluídas". Ambas estão `blocked`:
- t_c305e5fa (GATE higiene de branch) — blocked (run 11625).
- t_ca7fe1bc (sanitiza caption + tipos unknown) — blocked (run 11864).
- t_c7ad5b3f (telemetria `code` sem `error.message`) — blocked (run 11870).
Sem elas não existe "commit final" deste cartão para o passo 3 pedir.

## Passo 1 — decisão de branch (comando + evidência)
Comandos rodados agora neste workspace (base `dia/2026-10-13`, tip 96dd72dc5):

    $ for d in dia/2026-10-11 dia/2026-10-12 dia/2026-10-13; do \
        for c in 6370d2607 26800fce4; do \
          git merge-base --is-ancestor $c $d; echo "$c em $d -> exit=$?"; done; done
    6370d2607 em dia/2026-10-11 -> exit=1
    26800fce4 em dia/2026-10-11 -> exit=1
    6370d2607 em dia/2026-10-12 -> exit=1
    26800fce4 em dia/2026-10-12 -> exit=1
    6370d2607 em dia/2026-10-13 -> exit=1
    26800fce4 em dia/2026-10-13 -> exit=1

    $ git grep -l "log_message_attempt" dia/2026-10-11 dia/2026-10-12 dia/2026-10-13 -- supabase
    (vazio)

    $ git ls-tree -r --name-only dia/2026-10-13 | grep -i message_attempts
    (vazio)

Decisão: o GATE está **bloqueado** — o pai t_3403a565 (`v2/message-attempts-log-2610110930194b`
@6370d2607) e a branch de trabalho `v2/message-delivery-attempts-261011100456c9`
(@26800fce4) NÃO são ancestrais de nenhuma branch do dia. O código-alvo nem existe
na base: `git grep -n deliverClaimedMessage -- supabase/functions` na base volta vazio,
`supabase/functions/_shared/message-attempts.ts` não existe, e a migration
`20261011124430_message_attempts.sql` não está em `dia/2026-10-13`.

## Correção da afirmação sobre sanitização (pedido do passo 1)
A afirmação de que a sanitização "remove texto/caption" está ERRADA nos dois estados
vistos. Medido com `git show`:
- Na branch de trabalho (26800fce4, `message-delivery/index.ts`), o objeto de
  sanitização passa só `messageText: claim.content` — NÃO passa `caption`:
      const secrets: RedactionSecrets = {
        phone: claim.contact_phone,
        messageText: claim.content,
        tokens: [evolutionKey],
      };
  Logo, se essa branch fosse a base, a legenda continuaria crua. É exatamente o
  defeito da tarefa t_ca7fe1bc — que está bloqueada e não foi corrigido.
- No catch de `logMessageAttempt` (`_shared/message-attempts.ts`, 26800fce4) o campo
  `code` ainda é `error.message` (`code: error instanceof Error ? error.message : 'unknown'`)
  — defeito da t_c7ad5b3f, também não corrigido.
Ou seja: a sanitização NUNCA incluiu `caption`; passou a incluir `caption` é o que
ficou PENDENTE (não entregue).

Por que não houve bloqueio antes: o t_6ce3802a foi entregue/decomposto sobre a branch
de trabalho 26800fce4, sem checar a pré-condição de que o pai t_3403a565 estivesse
integrado na branch do dia. Só na 2ª rodada (GATE t_c305e5fa) a pré-condição foi
verificada e barrou o fluxo.

## Passo 2 — suíte/CI de edge (RESULTADO)
    $ deno test --no-check supabase/functions/message-delivery/index.test.ts
    running 8 tests from ./supabase/functions/message-delivery/index.test.ts
    ... ok (8)
    ok | 8 passed | 0 failed (80ms)

8/8 verdes, MAS a suíte da base NÃO cobre o leque de tentativas nem a caption:
`deliverClaimedMessage` e `logMessageAttempt` não existem na base, e o teste de edge
da branch de trabalho (`index.test.ts` @26800fce4) não roda aqui porque o código-alvo
dele não está integrado. Não há "job de CI aplicável" novo a rodar: o
`scripts/db-audit/message-attempts-log.test.sh` e a entrada no
`scripts/ci/check-test-inventory.mjs` são arquivos do pai, ausentes na base.

## Passo 3 — provas de aceite: NÃO PRODUZÍVEIS
- `git show --stat` do commit final: NÃO existe commit final deste cartão
  (nenhum refazer foi entregue; `git status --short` do meu workspace: vazio).
- Teste de mídia+legenda vermelho→verde: NÃO existe — o alvo (`deliverClaimedMessage`
  + sanitização) não está na base para escrever o teste contra ele.
- Diff com `unknown` (sem `any`/`eslint-disable`) e `code` sem `error.message`:
  NÃO existe — na branch de trabalho ainda há `data: any` com `eslint-disable` em
  `ServiceClient` e `code: error.message` no catch de `logMessageAttempt`.

## O que falta
Integrar o pai t_3403a565 (tabela `message_attempts` + RPC `log_message_attempt`) na
branch do dia e, sobre ela, entregar o refazer (caption + `unknown` + `code` sem
`error.message`). Só então este aceite pode ser fechado com prova.

## Estado do workspace
Branch `v2/relato-final-suites-edge-2610130048381e`, base `dia/2026-10-13` (96dd72dc5),
`git status --short` vazio, nenhum commit.
