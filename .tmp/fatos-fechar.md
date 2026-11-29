## FATOS MEDIDOS PELO FECHAR (14/10 09:39, gerados por máquina: valem mais que números escritos à mão)
```
 docs/LGPD-RETENTION-POLICY.md                      |  62 ++--
 scripts/ci/check-test-inventory.mjs                |   5 +
 scripts/db-audit/query-telemetry-retention.test.sh | 326 +++++++++++++++++++++
 src/integrations/supabase/types.ts                 |   1 +
 .../20261013043542_lgpd_retention_jobs.sql         | 279 ++++++++++++++++++
 .../20261014120646_query_telemetry_retencao.sql    | 121 ++++++++
 supabase/tests/lgpd_retention_jobs.sql             | 234 +++++++++++++++
 7 files changed, 999 insertions(+), 29 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261013043542_lgpd_retention_jobs.sql, supabase/migrations/20261014120646_query_telemetry_retencao.sql, supabase/tests/lgpd_retention_jobs.sql; padrão sensível: caminho:supabase/migrations/, caminho:supabase/tests/, padrão:SECURITY DEFINER, padrão:USING\s*\(\s*true\s*, padrão:WITH CHECK, padrão:\.delete\(\)|\bDELET
