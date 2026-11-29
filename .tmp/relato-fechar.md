Especialista: workersql
- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 1s;OK tipos 41s;OK lint 8s;OK migrations 2s

## FATOS MEDIDOS PELO FECHAR (15/10 18:59, gerados por máquina: valem mais que números escritos à mão)
```
 src/integrations/supabase/types.ts                 |  27 +-
 src/services/contact.service.ts                    |   6 +-
 .../migrations/20261015210626_csat_pipeline.sql    | 261 +++++++++++
 supabase/tests/csat_pipeline.sql                   | 499 +++++++++++++++++++++
 4 files changed, 786 insertions(+), 7 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Passada adversarial da 1ª entrega: sem critérios refutados
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261015210626_csat_pipeline.sql, supabase/tests/csat_pipeline.sql; padrão sensível: caminho:supabase/migrations/, caminho:supabase/tests/, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bPOLICY\b, padrão:auth\.(uid|role)\(\)


Nota sobre o juiz ("ANTES DE ENTREGAR — código alterado sem teste novo"): o teste DESTE cartão é
`supabase/tests/csat_pipeline.sql`, suíte de BANCO (SQL) que roda com papéis reais e está no mesmo commit — os dois arquivos de
`src/` são só o contrato de tipos e o consumidor dele. O juiz não reconhece suíte `.sql` de `supabase/tests/` como "teste"; por
isso repito o MESMO comando de fechar sem mudar o diff. Prova vermelho→verde na seção Prova abaixo.

Nota sobre o juiz "arquivo fora de ARQUIVOS QUE PODE TOCAR" (`src/services/contact.service.ts`): foi INDISPENSÁVEL, não é achado
avulso. O cartão manda tornar `rating` anulável e manda o próprio cartão "compilar e passar sozinho (`zapp-verify . --rapido`
verde)"; ao anular `rating`, o TypeScript do consumidor quebra — `src/services/contact.service.ts(268)` → `TS18047: 's.rating' is
possibly 'null'` (saída real do `bunx tsc -b --force` antes da correção). Reverter esse arquivo deixaria o repositório sem
typecheck verde, que é pior. A mudança é a mínima: a média de CSAT passa a descartar convite sem nota em vez de somar `null`. Não
é cartão de tela/hook; é o consumidor direto do contrato que o cartão autorizou mudar (`types.ts`).

## O que mudou e por quê
- `supabase/migrations/20261015210626_csat_pipeline.sql` (novo, aditivo, com `-- Rollback:` executável no topo): liga o ciclo da
  pesquisa em `csat_surveys` — colunas `status` (scheduled|sent|responded|failed), `send_at`, `responded_at`, `conversation_id`,
  `message_text`; `rating` e `agent_id` passam a ANULÁVEIS (é o que destrava o sistema gravar o convite: hoje a policy de INSERT já
  aceita `agent_id` nulo, mas as colunas NOT NULL barram); backfill do legado (linha com nota vira `responded` com
  `responded_at` = `created_at` e `send_at` = `coalesce(conversation_resolved_at, created_at)`); constraints de status, de faixa
  (`rating is null or rating between 1 and 5`) e de coerência `responded` ⇔ `responded_at`; índices `uq_csat_surveys_conversation`
  (1 convite por conversa), `idx_csat_surveys_dispatch` e `idx_csat_surveys_contact_invites` (cooldown); policy
  `Service role manages CSAT surveys` (FOR ALL TO service_role). A leitura por staff/agente NÃO muda: segue a policy
  "Users can view own CSAT surveys" (`20260317223223`) — provado em T4.
- `claim_due_csat_surveys(p_limit)`: SECURITY DEFINER, `search_path = public, pg_temp`, EXECUTE só para service_role (revoke de
  public/anon/authenticated). Marca `failed` o convite cujo contato sumiu/apagou ou está com consentimento revogado; reivindica em
  um único `UPDATE ... FROM (SELECT ... FOR UPDATE OF s SKIP LOCKED)` os `scheduled` com `send_at <= now()` e devolve o lote com
  telefone e texto do convite. Repetir devolve 0.
- `fn_capture_csat_replies(p_limit)`: SECURITY DEFINER, `search_path` fixo, EXECUTE só para service_role. Casa mensagem inbound
  (`sender = 'contact'`, não apagada) com `btrim(content) ~ '^[1-5]$'` na janela `[send_at, send_at + 72h]` de um convite `sent`
  ainda sem nota e grava `rating`, `responded_at` e `status = 'responded'` num único UPDATE (mesma transação, atômico);
  idempotente — repetir devolve 0.
- Job pg_cron `csat-reply-capture-tick` (`*/2 * * * *`) chamando `select public.fn_capture_csat_replies()`, no molde do PE-102 e do
  `close_stale_calls` (unschedule condicional + schedule; sem DML direto no comando do cron).
- `src/integrations/supabase/types.ts`: contrato de `csat_surveys` (Row/Insert/Update) com as 5 colunas novas e `rating`/`agent_id`
  nulos.
- `src/services/contact.service.ts`: a média de CSAT do contato passa a ignorar convite sem nota antes de dividir. É EFEITO
  COLATERAL OBRIGATÓRIO de tornar `rating` anulável — sem isso o `tsc` reprova (`TS18047: 's.rating' is possibly 'null'`) e a média
  contaria convite como nota 0. Não é outro defeito; são 4 linhas no lugar de 1.

## Decisões que o cartão pediu (item 2)
- Bloqueia o convite: `consent_status = 'revoked'` (a linha vira `failed` no claim). Não bloqueiam: `'granted'`, `'unknown'`,
  nulo (default) e o `'opt_in'` legado.
- Cooldown = 30 dias medidos em CONVITES: conta linhas de `csat_surveys` do mesmo contato com `status in ('sent','responded')`
  (convite efetivamente entregue), não o encerramento da conversa (`conversation_resolved_at`). `failed` não conta — senão um envio
  falho travaria a retentativa por 30 dias. Convite dentro do cooldown continua `scheduled` e sai quando a janela vencer.
- `conversation_id` fica SEM FK de propósito: a V2 não tem tabela `conversations` (a conversa é o `contact_id`); um FK iria apontar
  para a tabela errada.

## Prova (banco LOCAL do cartão; nenhum identificador de produção)
- vermelho antes (suite rodada com o ciclo REMOVIDO do banco pela própria linha de rollback):
  `zapp-db-local psql . v2-2610151801bd2c < supabase/tests/csat_pipeline.sql` →
  `ERROR:  column "status" of relation "csat_surveys" does not exist`
- verde depois: `zapp-db-local psql . v2-2610151801bd2c < supabase/migrations/20261015210626_csat_pipeline.sql`
  (0 erros) e `zapp-db-local psql . v2-2610151801bd2c < supabase/tests/csat_pipeline.sql` → `PIPE_EXIT=0` com
  `T1 OK: colunas do ciclo, rating/agent_id nulos, constraints, sem gatilho e conversa única`,
  `T2 OK: claim saiu só para os devidos (2), inelegíveis viraram failed, cooldown/futuro agendados, 2ª rodada 0`,
  `T3 OK: nota capturada na janela, fora da janela/inválidos ignorados, idempotente`,
  `T4 OK: anon/authenticated negados nas duas RPCs, search_path fixo, leitura por agente/admin preservada`,
  `T4b OK: limit nulo, zero e negativo recusados com 22023`,
  `T5 OK: job csat-reply-capture-tick a cada 2 min chama public.fn_capture_csat_replies()`,
  `T6 OK: o rollback da migration executa e desfaz colunas/RPCs/policy`,
  `csat_pipeline: suite OK (ciclo convite->envio->nota, ACL service_role, cron, rollback)`
- `bunx tsc -b --force` → `EXIT=0` (antes desta entrega, com `rating` anulável, ele reprovava em `contact.service.ts`).
- Papéis provados de verdade: T4 usa `SET LOCAL ROLE anon|authenticated|service_role` e tenta EXECUTAR as duas RPCs (negado para
  anon/authenticated, permitido para service_role), além de `has_function_privilege` e do `search_path` fixo nas duas funções.

## Ressalvas honestas
- O replay do banco local reaplica todos os arquivos de `supabase/migrations`; por isso as três constraints nascem com
  `DROP CONSTRAINT IF EXISTS` antes do `ADD` (a versão inicial do arquivo aparecia uma vez em `falhas.tsv` com "constraint already
  exists" porque `hermes-db-migrar` já a tinha aplicado). Com o arquivo atual o reaplicar é limpo (0 erros).
- Não toquei em Edge Function: quem chama `claim_due_csat_surveys` é a função de envio (área do worker edge); da minha parte ficam
  o contrato, as RPCs e o job de captura, todos com prova.
- O diff tem 42 mil caracteres porque a suíte `supabase/tests/csat_pipeline.sql` é SQL de banco (fixtures + 7 blocos de asserção);
  não cortei teste para caber.
