Especialista: hugo

## O que mudou e por quê
- src/hooks/auth/useMFA.ts
  - `mapMfaError` (novo, exportado): traduz o erro do GoTrue/Supabase para UMA mensagem
    pt-BR — `over_request_rate_limit`/429 -> "Muitas tentativas. Aguarde alguns minutos
    antes de tentar de novo."; `mfa_verification_failed`/`Invalid TOTP code entered` ->
    "Código inválido. Confira o código no app autenticador e tente novamente.";
    `mfa_challenge_expired` -> "O código expirou..."; `mfa_factor_name_conflict` ->
    "Já existe um fator com esse nome...". É a fonte única do texto: o toast e o erro
    lançado saem da mesma string, então nunca aparece o inglês cru ("Invalid TOTP code
    entered", "over_request_rate_limit") nem dois textos diferentes para a mesma falha.
  - `enrollTOTP`/`verifyTOTP`/`unenroll`/`cancelEnroll`: em falha, mostram o toast UMA vez
    com a mensagem mapeada e lançam `new Error(mesmaMensagem)` (telas com erro inline
    exibem exatamente o mesmo texto).
  - `defaultFriendlyName`: o `friendly_name` fixo ("Authenticator App") foi trocado por um
    nome único com carimbo de data/hora ("App Autenticador AAAA-MM-DD HH:MM:SS"), para não
    colidir no GoTrue (`mfa_factor_name_conflict`) no segundo cadastro.
  - `removeStaleUnverifiedFactors` (novo): antes de cadastrar, remove fatores `unverified`
    que sobraram de cadastros abandonados (melhor esforço; se a limpeza falhar, o cadastro
    novo segue — testado).
  - `cancelEnroll` (novo, exposto no retorno do hook): desfaz o cadastro em andamento —
    faz `unenroll` do fator pendente (`enrollmentData.id`) e de qualquer `unverified` que
    tenha sobrado, limpa `enrollmentData` e invalida `MFA_TOTP_QUERY_KEY`. É o que o
    diálogo precisa chamar ao cancelar/fechar (entrego o hook; a ligação na tela é do card
    do iris, t_ee1eef8e).
  - `fetchFactors`: parou de engolir erro — registra e RELANÇA (antes devolvia `[]`, o que
    fazia falha de leitura virar "nenhum 2FA"). Novo `refreshFactorsSilently` é usado
    depois de verify/unenroll/cancel: falha de refresh não invalida a operação que já deu
    certo (evita mostrar erro para quem já verificou).
- src/hooks/__tests__/useMFA.test.tsx
  - novos testes: mapeamento (rate limit x código inválido x expirado x nome em conflito),
    "nunca devolve o inglês cru", `friendly_name` único, remoção do `unverified` antes do
    cadastro, limpeza que falha não trava o cadastro, `cancelEnroll` faz unenroll do
    pendente, UMA mensagem por erro (toast 1x com o texto pt-BR e o erro lançado com o
    MESMO texto), `fetchFactors` relança.

## Prova
- vermelho antes: `git show HEAD:src/hooks/auth/useMFA.ts` sobre o teste novo ->
  `npx vitest run src/hooks/__tests__/useMFA.test.tsx` -> `Test Files 1 failed (1); Tests 8 failed | 5 passed (13)`
- verde depois: `npx vitest run src/hooks/__tests__/useMFA.test.tsx` ->
  `Test Files 1 passed (1); Tests 13 passed (13)`
- verificação: `zapp-verify . --rapido` -> `VERIFY: VERDE SEM BANCO (92s)`

## O que NÃO fiz e por quê
- Não toquei nos componentes (MFAEnroll/MFAVerify/MFASettings/TwoFactorAuth): fora dos
  ARQUIVOS QUE PODE TOCAR deste cartão; a ligação de `cancelEnroll` no cancelar/fechar e o
  tratamento do `fetchFactors` que agora relança vão no card do iris (t_ee1eef8e) —
  registrei no comentário do cartão.
- O teste "enrollTOTP calls mfa.enroll" teve a expectativa de `friendlyName` atualizada de
  'Authenticator App' para o nome único (exigido pelo cartão/comment): é mudança de
  expectativa, não afrouxamento — a verificação nova é mais forte (exige o carimbo e um
  nome explícito não repetido).
