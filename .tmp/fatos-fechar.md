## FATOS MEDIDOS PELO FECHAR (17/10 14:38, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/evolution-control-authz.test.ts      |  42 +-
 supabase/functions/_shared/cors-origins.ts         |  36 ++
 .../functions/_shared/evolution-control-authz.ts   | 173 ++++++--
 supabase/functions/_shared/gmail-helpers.ts        |  75 +++-
 supabase/functions/_shared/schemas.ts              |  75 +++-
 supabase/functions/_shared/sts-upload.ts           | 109 +++++
 supabase/functions/_shared/validation.ts           | 107 +++--
 supabase/functions/ai-kb-ingest/index.test.ts      |  10 +
 supabase/functions/ai-proxy/index.test.ts          |   9 +
 supabase/functions/ai-suggest-reply/index.test.ts  |  80 ++++
 supabase/functions/ai-suggest-reply/index.ts       |  25 +-
 .../functions/approve-password-reset/index.test.ts |  97 ++++-
 supabase/functions/approve-password-reset/index.ts |  53 ++-
 supabase/functions/auth-login/index.test.ts        | 455 +++++++++++++++++++--
 supabase/functions/auth-login/index.ts             | 243 ++++++++++-
 .../functions/classify-audio-meme/index.test.ts    |   5 +
 supabase/functions/classify-emoji/index.test.ts    |   6 +
 supabase/functions/classify-sticker/index.test.ts  |   5 +
 supabase/functions/create-user/index.test.ts       |  42 +-
 supabase/functions/create-user/index.ts            |  16 +-
 supabase/functions/detect-new-device/index.ts      |  77 ++--
 .../functions/elevenlabs-dialogue/index.test.ts    |   5 +
 supabase/functions/elevenlabs-sfx/index.test.ts    |  58 +++
 supabase/functions/elevenlabs-sfx/index.ts         |  12 +-
 supabase/functions/elevenlabs-sts/index.test.ts    |  36 ++
 supabase/functions/elevenlabs-sts/index.ts         |  97 ++---
 26 files changed, 1693 insertions(+), 255 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/functions/_shared/__tests__/evolution-control-authz.test.ts, supabase/functions/_shared/cors-origins.ts, supabase/functions/_shared/evolution-control-authz.ts, supabase/functions/_shared/gmail-helpers.ts, supabase/functions/_shared/schemas.ts, supabase/functions/_shared/sts-upload.ts, supabase/functions/_shared/validation.ts; diff grande (125357 caracteres): cartão dever
