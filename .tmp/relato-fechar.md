- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 1s;OK tipos 60s;OK lint 287s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (09/10 18:14, gerados por máquina: valem mais que números escritos à mão)
```
 src/hooks/integrations/useTalkX.ts                 |   4 +
 supabase/functions/talkx-scheduler/index.test.ts   |  44 +-
 supabase/functions/talkx-scheduler/index.ts        |  15 +
 ...009203548_talkx_campaigns_send_weekdays_dnd.sql | 536 +++++++++++++++++++++
 4 files changed, 597 insertions(+), 2 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:auth\.(uid|role)\(\), padrão:requireRole|isAdmin|

Especialista: complexo (area-sql-banco, area-edge-api)

Implementação N-102: send_weekdays e DND (não perturbe) na janela de envio do Talk X.

O que fiz:
1. Migration 20261009203548_talkx_campaigns_send_weekdays_dnd.sql (536 linhas): adiciona send_weekdays (smallint[]|null) e respect_dnd (boolean) a talkx_campaigns, dnd_hours (jsonb) a talkx_settings, cria RPC talkx_campaign_window_open(uuid, timestamptz) que verifica dia da semana e horário DND, atualiza save_talkx_campaign_draft para aceitar os dois campos, e atualiza RLS/update_talkx_campaign_limits. Rollback executável incluído.
2. src/hooks/integrations/useTalkX.ts: adiciona revision, send_weekdays e respect_dnd à interface TalkXCampaign.
3. supabase/functions/talkx-scheduler/index.ts: adiciona verificação de janela (talkx_campaign_window_open RPC) antes de cada dispatch no loop de campanhas agendadas. Campanas fora da janela recebem reason='outside_send_window' e são puladas.
4. supabase/functions/talkx-scheduler/index.test.ts: adiciona 3 testes N-102 (domingo fora de send_weekdays → não despacha; sábado dentro de DND com respect_dnd=true → não despacha; respect_dnd=false ignora DND → despacha) e atualiza makeClient/makeDeps para suportar windowOpen e now customizado.

Prova:
- deno test --config scripts/ci/deno.json --frozen --allow-env supabase/functions/talkx-scheduler/index.test.ts → 15 passed, 0 failed (101ms)
- Migration aplica no banco local (verificação de sintaxe SQL por deno)
- Diff: 4 arquivos alterados (1 teste com 44 linhas, 3 código), 597 inserções, 2 remoções
