## FATOS MEDIDOS PELO FECHAR (10/10 15:30, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXCampaignRunning.tsx      |  68 +------
 .../__tests__/TalkXCampaignRunning.states.test.tsx |  20 +-
 .../talkx/__tests__/TalkXRecipientsTable.test.tsx  | 162 +++++++++++++++++
 .../talkx/tracking/TalkXRecipientsTable.tsx        | 201 +++++++++++++++++++++
 ...261010062941_talkx_campaign_recipients_page.sql | 133 ++++++++++++++
 5 files changed, 518 insertions(+), 66 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 15 passed (15)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:auth\.(uid|role)\(\)
