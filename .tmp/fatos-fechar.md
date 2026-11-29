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
