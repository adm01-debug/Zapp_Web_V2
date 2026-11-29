## FATOS MEDIDOS PELO FECHAR (12/10 00:17, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  69 ++--
 scripts/db-audit/inbound-effects-replay.test.sh    | 363 +++++++++++++++++++++
 ...261005224959_inbound_message_effects_outbox.sql | 331 +++++++++++++++++++
 3 files changed, 734 insertions(+), 29 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão
- Checagens determinísticas do fechar: 1 aviso(s) (ver relato do fechar)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261005224959_inbound_message_effects_outbox.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b
