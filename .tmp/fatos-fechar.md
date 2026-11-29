## FATOS MEDIDOS PELO FECHAR (13/10 06:01, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  53 ++++-
 src/components/email/EmailChatInbox.tsx            | 110 ++++++++-
 ...ilChatInbox.reconectarBusca.integracao.test.tsx | 261 +++++++++++++++++++++
 src/components/gmail/GmailAccountSelector.tsx      |  51 ++++
 src/hooks/gmail/gmailTypes.ts                      |   9 +-
 src/hooks/integrations/useGmail.ts                 |  54 ++++-
 src/integrations/supabase/types.ts                 |  14 ++
 src/lib/emailThreadQuery.ts                        |  62 ++++-
 .../20261013230000_search_email_threads.sql        | 154 ++++++++++++
 9 files changed, 732 insertions(+), 36 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 4 passed (4)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261013230000_search_email_threads.sql; padrão sensível: caminho:supabase/migrations/, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:search_path, padrão:service_role|SERVICE
