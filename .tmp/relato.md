Especialista: senior (area-sql-banco)

Refazer 1 — rebase sobre a ponta do dia e resolução do conflito que barrava a integração.
Base do rebase: dia/2026-10-14 (f5885801b1). Commit resultante: 178914d736,
sobre a branch v2/refazer-rollback-outbox-inbound-69-manif-261007055768cc.

Ponto 1 — conteúdo aprovado, nada a corrigir.
Conferi por diff que a migration
(supabase/migrations/20261005224959_inbound_message_effects_outbox.sql, 330 linhas)
e o teste (scripts/db-audit/inbound-effects-replay.test.sh, 362 linhas) estão
byte a byte idênticos ao commit anterior aprovado a8d21274fe
(`git diff a8d21274fe..HEAD -- <esses 2 arquivos>` vazio). Nenhuma linha de
conteúdo foi alterada; o rollback (`-- Rollback:` no topo) continua restaurando
a assinatura de 8 args, os GRANTs e removendo tabela/funções novas.

Ponto 2 — rebase sobre a ponta do dia + conflito resolvido.
O commit anterior tinha como base dia/2026-10-09 e conflitava com a ponta.
Rebaseei sobre dia/2026-10-14 (f5885801b1, ponta vigente em 14/10/2026).
Houve 1 conflito, em scripts/ci/check-test-inventory.mjs: a ponta adicionou o
bloco N-118 (talkx-campaign-window-open) exatamente onde este cartão insere a
linha da ALLOWLIST. Resolução: mantive as duas inclusões (a da ponta e a deste
cartão, `scripts/db-audit/inbound-effects-replay.test.sh`), sem remover nem
reordenar nada da ponta. Prova: `node scripts/ci/check-test-inventory.mjs`
não lista mais o arquivo deste cartão como órfão (os 6 órfãos restantes são
pré-existentes da ponta, de outros cartões, verificados via ls-tree na base).

Ponto 3 — testes rodados e nova entrega.
- scripts/db-audit/inbound-effects-replay.test.sh (docker, PG 17 descartável,
  SQL extraído das migrations, sem mock): todos os checks passaram, blocos
  A (defeito anterior), B (migration+outbox), C (fromMe) e D (rollback
  executado: D.1–D.9, assinatura de 8 args restaurada, outbox removida).
  Saída final: `[OK] inbound-effects-replay: todos os checks passaram`.
- zapp-verify <cópia> --rapido: VERDE SEM BANCO (285s) — db_guard OK, tipos OK,
  lint OK, migrations OK; banco_local não verificado (sem nome de conjunto; a
  prova de banco é o replay acima, que executa o SQL de verdade).
- Regressão ao lado (chamador whatsapp-webhook, comando do ci.yml com as
  flags canônicas): deno test index.test.ts — 9 passed, 0 failed.
  (Sem as flags o Deno nega env; falha ambiental do meu primeiro comando,
  não do código.)

Arquivos (git diff --name-only f5885801b...HEAD):
scripts/ci/check-test-inventory.mjs
scripts/db-audit/inbound-effects-replay.test.sh
supabase/migrations/20261005224959_inbound_message_effects_outbox.sql
Diff: 3 arquivos, +693/-0, patch -U3 com 49.649 caracteres (< teto de 90k).
Sem referência a banco de produção em linhas adicionadas.

Não feito (fora do escopo, registrado em comentário no cartão): o chamador
supabase/functions/whatsapp-webhook/index.ts passa 8 args nomeados (sem
p_from_me) na ponta e na base — a fiação do p_from_me no Edge pertence a outro
cartão da série #69; mexer ali seria diff maior que o título.
