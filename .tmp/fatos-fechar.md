## FATOS MEDIDOS PELO FECHAR (14/10 07:52, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  40 ++--
 docs/adr/ADR-007-porteiro-pos-login.md             |  90 ++++++++
 src/pages/SSOCallback.tsx                          | 147 +++++++++---
 .../__tests__/SSOCallback.erro-sanitizado.test.tsx | 161 +++++++++++--
 .../SSOCallback.porteiro-pos-login.test.tsx        | 173 ++++++++++++++
 supabase/functions/post-login-gate/index.test.ts   | 255 +++++++++++++++++++++
 supabase/functions/post-login-gate/index.ts        | 232 +++++++++++++++++++
 7 files changed, 1035 insertions(+), 63 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 17 passed (17)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:rateLimit|rate_limit, padrão:requireRole|isAdmin|, padrão:service_role|SERVICE, padrão:verifyHmac|signature
