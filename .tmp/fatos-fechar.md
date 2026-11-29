## FATOS MEDIDOS PELO FECHAR (11/10 16:10, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  36 ++-
 scripts/ci/check-test-inventory.mjs                |   6 +
 scripts/db-audit/evolution-observability.test.sh   | 251 ++++++++++++++
 src/integrations/supabase/types.ts                 |  87 +++++
 .../20261011184530_evolution_observability.sql     | 360 +++++++++++++++++++++
 5 files changed, 723 insertions(+), 17 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261011184530_evolution_observability.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:USING\s*\(\s*true\s*, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bGRANT\b
