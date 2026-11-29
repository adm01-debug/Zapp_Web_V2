## FATOS MEDIDOS PELO FECHAR (09/10 07:56, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   1 +
 scripts/db-audit/inbound-effects-replay.test.sh    | 362 +++++++++++++++++++++
 ...261005224959_inbound_message_effects_outbox.sql | 330 +++++++++++++++++++
 3 files changed, 693 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261005224959_inbound_message_effects_outbox.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b
