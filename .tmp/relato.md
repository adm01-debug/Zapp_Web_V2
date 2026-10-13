Especialista: worker (sql) (area-sql-banco)

Ponto do juiz (arquivos fora de 'ARQUIVOS QUE PODE TOCAR'): os 3 arquivos —
`.github/workflows/db-live-guard.yml`, `.github/workflows/db-guard.yml` e
`scripts/db-audit/consolidar-veredito.mjs` — sao INDISPENSAVEIS e nao revertiveis:
sem registrar a guarda no `db-live-guard` e no veredito (`PASSOS`/`ORDEM_CAUSA`) e
sem ligar o `.test.sh` ao `db-guard`, os DOIS arquivos novos do cartao nunca
rodariam nem seriam contabilizados — seria guarda de fachada. O cartao pede
exatamente "chamado no db-live-guard e na prova de replay"; e isso que estes 3
arquivos fazem. Uma linha cada, sem afrouxar nada.

## O que mudou e por quê
- `scripts/db-audit/check-live-invariants.sql` (NOVO): guarda GERAL, fail-closed e
  read-only sobre o catalogo, que reprova o banco de hoje em 6 invariantes que so
  tinham guarda parcial no `db-live-guard`: (1) toda tabela/particao de `public`
  com RLS ligado; (2) toda view de `public` com `security_invoker`; (3) nenhuma
  matview de `public` legivel por `anon`/`authenticated`; (4) toda `SECURITY
  DEFINER` de `public` com `search_path` fixo; (5) nenhuma policy de ESCRITA
  (`USING`/`WITH CHECK` = true) para `authenticated`/PUBLIC fora da allowlist
  documentada; (6) nenhuma funcao de `public` nem comando de `cron.job` citando
  `public.<algo>` inexistente. Cada furo nomeia o objeto no erro. Escopo: schema
  `public` (as tabelas do app vivem nele); particoes entram, foreign tables nao.
  Guardas de vacuidade (alvo sem tabela/view/SECDEF nao e aprovacao) e `anon`/
  `authenticated` ausentes falham fechado.
- `scripts/db-audit/check-live-invariants.test.sh` (NOVO): prova, em
  `postgres:17-alpine` descartavel, que a guarda NAO e vacua nem frouxa — monta
  cada violacao, exige o bloqueio (status != 0) com o objeto nomeado, desfaz e
  exige verde. Cobre tambem os falsos positivos: policy de LEITURA aberta,
  escrita true so para `service_role`, role herdada por `authenticated`, literal/
  comentario com nome parecido, matview sem GRANT.
- `.github/workflows/db-live-guard.yml`: novo passo `live-invariants` que chama a
  guarda contra o banco vivo e grava `/tmp/step-live-invariants.log`; log incluido
  nas evidencias.
- `scripts/db-audit/consolidar-veredito.mjs`: registro do passo em `PASSOS` e
  `ORDEM_CAUSA` — sem isso o `db-live-guard` nao gateia pelo passo novo
  (guarda de fachada). Ha teste que exige esse registro (`.test.mjs`).
- `.github/workflows/db-guard.yml`: passo que roda o `.test.sh` na esteira de
  replay (disposable postgres) com `retry-disposable-postgres-test.sh`.

Fora da minha area (banco): toquei `consolidar-veredito.mjs` e os dois workflows
porque a guarda so vale se for CHAMADA e CONTABILIZADA; sem isso ela nunca roda.
Se o worker (ci) preferir outro formato de passo, e so ajustar.

## Prova
- vermelho antes / verde depois: `bash scripts/db-audit/check-live-invariants.test.sh`
  monta t_sem_rls, v_sem_invoker, mv_vaza, f_sem_sp, p_aberta, f_ref, cron job_zz
  e recebe `ERROR: INV-LIVE (RLS/VIEW/MV/SECDEF/POL/REF): ...` com o objeto
  nomeado; ao desfazer, `NOTICE: INV-LIVE OK`. Resumo final:
  `Invariantes do banco vivo (postgres:17-alpine): 32 cenarios aprovados.` (RC=0)
- contra o schema REAL (copia local descartavel, read-only):
  `psql <DB_URL> -f scripts/db-audit/check-live-invariants.sql` ->
  `NOTICE: INV-LIVE OK — 170 tabela(s) com RLS, 12 view(s) com security_invoker,
  285 SECURITY DEFINER com search_path, 0 matview exposta, 0 policy de escrita
  aberta, 0 referencia pendurada.` (RC=0)
- `node --test scripts/db-audit/consolidar-veredito.test.mjs` -> `pass 12; fail 0`
- `zapp-verify . --rapido` -> `OK db_guard; OK tipos; OK lint; OK migrations;
  VERIFY: VERDE SEM BANCO`

## Allowlist (invariante 5) — por que ela nao e zero
Allowlist por POLICY (nao por tabela), documentada no proprio arquivo:
`department_invites: dept_invites_insert_authenticated` e
`department_invites: dept_invites_delete_authenticated`. Nasceram deliberadas em
`20260927520000_add_department_rls_policies.sql` (gestao de convite de
departamento por qualquer autenticado) e foram mantidas no endurecimento do
team-chat (`20260928460000` revogou so o `anon`). Sao as UNICAS de `public` hoje.
A allowlist e por policy: uma policy aberta NOVA na mesma tabela continua
reprovando (provado no teste). `service_role` nao entra (tem BYPASSRLS por desenho).

## O que NÃO fiz e por quê
- Nao alterei policy/GRANT/RLS de nada: a guarda e read-only e este cartao e so a
  guarda. Se `department_invites` (escrita aberta a authenticated) for considerada
  um furo a fechar, e outro cartao — a guarda ja a deixa visivel na allowlist.
- Nao liguei o `.test.sh` a `check-test-inventory`-ALLOWLIST nem criei testes
  novos de produto. Nao toquei producao: a prova contra schema real foi numa copia
  local descartavel, read-only.
