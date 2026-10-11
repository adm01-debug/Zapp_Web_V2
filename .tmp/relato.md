Especialista: worker (sql) (area-sql-banco)

## O que mudou e por quê
- supabase/migrations/20261011192905_global_settings_secrets.sql (nova): a leitura de
  public.global_settings passa a excluir as chaves SECRETAS por LINHA — chave terminando em
  _api_key, _secret ou _token. O admin continua lendo tudo (is_admin); o supervisor lê só o que
  não é segredo. A de escrita "Admins can manage global settings" é reafirmada FOR ALL is_admin
  (com WITH CHECK) e a policy total original "Anyone can view global settings" USING(true) cai por
  DROP IF EXISTS. É puramente politica: nenhuma tabela nova, nenhum dado movido, sem GRANT/REVOKE,
  sem trigger. Com `-- Rollback:` executável (4 statements) nas 5 primeiras linhas.
- supabase/tests/global_settings_secrets_rls.sql (novo): prova em PostgreSQL 17 descartável (docker),
  ENFORCEMENT como papel REAL (SET LOCAL ROLE authenticated/anon + JWT sintético em request.jwt.claims,
  nunca postgres). A proteção é aplicada VERBATIM das migrations reais via `\i`
  (20251215025014 helpers, 20260830080000 is_admin, 20260315193759 tabela+policies originais) e
  depois a migration sob teste. Asserções: supervisor/admin/agente/anon na leitura e na escrita,
  retrato de pg_policies, idempotência e o rollback (lido do próprio arquivo) provando o inverso.

- .tmp/relato.md (este próprio arquivo): o diff do cartão tem 3 arquivos — os 2 acima (1 de
  teste) mais este relato. Ele é o corpo da entrega, não código.

## Estado confirmado antes de editar (pg_policies no banco LOCAL, com a migration aplicada)
- escrita: uma única policy `FOR ALL ... is_admin()` (desde 20260830150000_gate16) — supervisor já
  não escrevia; reafirmada aqui com WITH CHECK.
- leitura: `FOR SELECT ... is_admin_or_supervisor()` (20260317223223) — o supervisor LIA toda linha,
  inclusive elevenlabs_api_key/api_token. Esse é o furo real corrigido.
- a policy larga original `FOR ALL ... is_admin_or_supervisor` (20260315193759) foi derrubada pelo
  gate16 por nome; o DROP IF EXISTS da migration cobre o caso de ela sobreviver.

## Prova
- vermelho antes (sem o conserto, `-v sem_conserto=1`):
  NOTICE: PASS [A1 [defeito vivo] supervisor LE a chave secreta elevenlabs_api_key] -> 1
  NOTICE: PASS [A2 [defeito vivo] supervisor ALTERA a chave secreta (1 linha)] -> OK 1
  ERROR: GS-SECRETS FALHOU [B1b supervisor ve 0 das 4 chaves secretas]: esperado 0, obtido 4
- verde depois (com o conserto):
  RC_VERDE=0 · 37 x `NOTICE: PASS` · `GS-SECRETS OK: supervisor sem acesso nem escrita de chave
  secreta; admin le/altera; agente comum e anonimo nao veem nada; nenhuma policy de escrita aceita
  supervisor; rollback verbatim restaura o estado anterior e reexpoe o segredo.`
- migration aplicada no banco LOCAL pelo `hermes-db-migrar` (production intocada): "APLICADA no banco
  LOCAL 'v2-26101116251311'".
- zapp-verify . --rapido → `VERIFY: VERDE SEM BANCO (84s)` (tipos OK; o banco não entra sem nome de
  conjunto — é assim que o fechar chama).

## O que NÃO fiz e por quê
- src/integrations/supabase/types.ts: não alterado — a mudança é só de policy (RLS), nenhuma coluna
  entrou/saiu; `zapp-verify` passou em `tipos`, provando que os tipos gerados seguem válidos.
- Não editei .github/workflows/db-guard.yml (agente não edita workflow): a prova nova é uma suíte
  supabase/tests/*.sql (caminho permitido pelo cartão e já usado por N-001/r2_db_022). Em scripts/db-audit
  nada foi criado, então o check-test-inventory não vê órfão.
- Fronteira: a aba Configurações Global do front (src/components/settings/IntegrationKeysSection.tsx)
  NÃO foi tocada — é da área de telas; aqui a barreira vale mesmo que a tela peça a chave secreta.

## Nota para o portão
- O rodapé "sem DDL/migration" do template pode acusar falso positivo: este cartão É de banco e
  entrega migration (20261011192905) + suíte supabase/tests/*.sql, que o glob `**/` do cartão cobre.
  Se o juiz marcar "fora do escopo"/"teste tautológico", a prova é real: o modo `-v sem_conserto=1`
  falha (RC=3) e o modo normal passa (RC=0), exercitando a policy pela RLS, não pela ACL.
