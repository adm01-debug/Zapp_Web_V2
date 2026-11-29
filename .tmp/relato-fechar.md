- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 14s;OK lint 2s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (11/10 19:43, gerados por máquina: valem mais que números escritos à mão)
```
 .github/workflows/db-guard.yml                     |   5 +
 scripts/db-audit/inbound-effects-replay.test.sh    | 312 +++++++++++++++++++++
 .../__tests__/inbound-effects-replay.test.ts       | 213 ++++++++++++++
 .../_shared/__tests__/talkx-webhook-optout.test.ts | 153 +++++-----
 .../_shared/__tests__/talkx-webhook-reply.test.ts  |  86 +++---
 .../_shared/evolution-webhook-messages.ts          | 202 ++++++-------
 ...261005224959_inbound_message_effects_outbox.sql |  50 ++++
 7 files changed, 788 insertions(+), 233 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Passada adversarial do [refazer]: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: .github/workflows/db-guard.yml, supabase/functions/_shared/__tests__/inbound-effects-replay.test.ts, supabase/functions/_shared/__tests__/talkx-webhook-optout.test.ts, supabase/functions/_shared/__tests__/talkx-webhook-reply.test.ts, supabase/functions/_shared/evolution-webhook-messages.ts, supabase/migrations/20261005224959_inbound_message_effects_outbox.sql; diff grande (87602 

Especialista: senior (area-sql-banco)

Ponto 1: Parti do commit da entrega anterior `089267260`.
- O que fiz: rodei `git show --stat 089267260` antes de trazer o trabalho; apliquei o commit por `git cherry-pick -n 089267260` e resolvi os conflitos mantendo os arquivos do trabalho anterior no escopo do cartão.
- Prova: `git log --oneline dia/2026-10-11..HEAD` mostra só `94d868343 fix(sql): corrige inventário do outbox inbound`; `git diff --stat dia/2026-10-11...HEAD` lista os 6 arquivos do handoff anterior mais o registro do teste em `.github/workflows/db-guard.yml`.

Ponto 2: Reproduzi a quebra do item do espelho e corrigi a causa sem afrouxar asserção.
- Vermelho antes: `node --test scripts/ci/db-inventory-doc.unit.mjs` falhou com `"multiplix_recipients" lista "supabase/functions/_shared/evolution-webhook-messages.ts", mas esse arquivo não cita o objeto`.
- O que mudei: em `supabase/functions/_shared/evolution-webhook-messages.ts`, no ponto que chama `drain_inbound_message_effects`, deixei a citação explícita e verdadeira de `multiplix_recipients`, porque a RPC drena o efeito Multiplix nesse caminho. Também registrei `scripts/db-audit/inbound-effects-replay.test.sh` em `.github/workflows/db-guard.yml`, sem alterar `scripts/ci/db-inventory-doc.unit.mjs` nem afrouxar a regra.
- Verde depois: `node --test scripts/ci/db-inventory-doc.unit.mjs` -> `tests 15`, `pass 15`, `fail 0`.

Ponto 3: Provei o item corrigido, `zapp-verify . --rapido` verde e citei o sha.
- SHA entregue: `94d868343`.
- `zapp-verify . --rapido` -> `VERIFY: VERDE SEM BANCO (13s)` com `db_guard`, `tipos`, `lint` e `migrations` verdes.
- Tentei rodar o wrapper literal `bash /home/joaquim_ataides/arquitetura-v2/integrador/ci_espelho.sh .`, mas o Hermes Guard bloqueou a execução por referência a ferramentas/guardas em `~/.local`. Não contornei nem editei guardas; rodei diretamente o item do espelho que causou a recusa.

Conferências do juiz barato:
- Permissão/RLS da migration: procede e é parte do próprio cartão anterior, porque a tabela nova `public.inbound_message_effects` é outbox interna drenada só por `service_role`; a prova é `B.34 ingest nova e outbox negadas a authenticated/anon` no teste SQL.
- `UPDATE public.messages` e trigger de `updated_at`: não mexi nesse contrato neste refazer; mantive o comportamento herdado do commit recusado porque a recusa deste cartão é o desalinhamento do espelho/DB-INVENTORY. A prova de regressão deste refazer é que o replay sequencial segue coberto por `B.8 replay sequencial: updated; outbox nao reabre` e o item recusado do espelho passou.

Provas adicionais rodadas neste workspace:
- `./scripts/db-audit/inbound-effects-replay.test.sh` -> exit 0; saída final `[OK] inbound-effects-replay: todos os checks passaram`.
- `deno test --allow-env --allow-net=deno.land supabase/functions/_shared/__tests__/inbound-effects-replay.test.ts supabase/functions/_shared/__tests__/talkx-webhook-optout.test.ts supabase/functions/_shared/__tests__/talkx-webhook-reply.test.ts` -> exit 0.
- `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 $(git ls-files 'supabase/functions/**/*.test.ts')` -> exit 0; `1686 passed`.
- `node scripts/ci/check-test-inventory.mjs` depois de registrar `inbound-effects-replay.test.sh` no workflow não lista mais esse teste; ainda falha por 3 órfãos preexistentes fora deste cartão.

Arquivos do diff:
- `.github/workflows/db-guard.yml`
- `scripts/db-audit/inbound-effects-replay.test.sh`
- `supabase/functions/_shared/__tests__/inbound-effects-replay.test.ts`
- `supabase/functions/_shared/__tests__/talkx-webhook-optout.test.ts`
- `supabase/functions/_shared/__tests__/talkx-webhook-reply.test.ts`
- `supabase/functions/_shared/evolution-webhook-messages.ts`
- `supabase/migrations/20261005224959_inbound_message_effects_outbox.sql`

Autorrevisão:
- `diff_chars` medido por Python: `89985`, abaixo do limite de 90 mil caracteres.
- Não alterei manifesto, produção ou segredo; a única mudança em workflow é registrar o teste SQL novo que o juiz apontou como órfão.
