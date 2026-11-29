## FATOS MEDIDOS PELO FECHAR (11/10 10:00, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   5 +
 scripts/db-audit/message-attempts-log.test.sh      | 286 +++++++++++++++++++++
 src/integrations/supabase/types.ts                 |  81 ++++++
 .../migrations/20261011124430_message_attempts.sql | 199 ++++++++++++++
 4 files changed, 571 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261011124430_message_attempts.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bPOLICY\b, padrão:\bREVOKE\b
