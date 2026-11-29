## FATOS MEDIDOS PELO FECHAR (11/10 10:31, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   5 +
 scripts/db-audit/message-attempts-log.test.sh      | 286 +++++++++++++++++++
 src/integrations/supabase/types.ts                 |  81 ++++++
 .../_shared/__tests__/message-attempts.test.ts     | 161 +++++++++++
 supabase/functions/_shared/message-attempts.ts     | 233 ++++++++++++++++
 supabase/functions/message-delivery/index.test.ts  | 182 +++++++++++-
 supabase/functions/message-delivery/index.ts       | 306 ++++++++++++++++-----
 .../migrations/20261011124430_message_attempts.sql | 199 ++++++++++++++
 8 files changed, 1374 insertions(+), 79 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/functions/_shared/__tests__/message-attempts.test.ts, supabase/functions/_shared/message-attempts.ts, supabase/migrations/20261011124430_message_attempts.sql; diff grande (75384 caracteres): cartão deveria ser menor; padrão sensível: caminho:supabase/functions/_share, caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDRO
