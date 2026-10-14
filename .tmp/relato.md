Especialista: iris

FAIXA DO PAI: commit 037015d6 do cartão t_9b147a2f (src/hooks/auth/useMFA.ts e src/hooks/__tests__/useMFA.test.tsx) — veio por cherry-pick porque a minha base (dia/2026-10-14) não tinha o PH-07, e este cartão depende do contrato dele: é o hook que passou a lançar erro (o que o MFAVerify precisa capturar) e que expõe o cancelEnroll que o MFASettings agora chama. NÃO é deste cartão: nenhum dos dois arquivos foi alterado por mim, os dois entraram idênticos ao commit do pai.

## O que mudou e por quê
- src/pages/TwoFactorAuth.tsx: sobra UM só botão de saída e ele é quem encerra a sessão (signOut antes do navigate('/auth')); antes havia dois "Voltar para login", um com signOut e outro só com navigate — este último devolvia a pessoa ao ciclo preso no /2fa. O estado de erro ganhou "Tentar de novo", que refaz a leitura de assurance por um novo estado (`tentativa`), sem derrubar a sessão.
- src/components/mfa/MFAVerify.tsx: depois de uma recusa o campo volta habilitado, recebe o foco de volta e o erro fica ligado ao input (aria-describedby + aria-invalid + role="alert"). A mensagem exibida é a pt-BR que o hook produziu (distingue "muitas tentativas" de "código inválido"), não mais um "Código inválido" fixo. O fetchFactors, que agora relança, ganhou catch: antes a promise rejeitada ficava sem tratamento e a tela dizia "Nenhum fator MFA encontrado" (ausência de dado apresentada como dado).
- src/components/mfa/MFAEnroll.tsx: removido o botão de copiar o segredo para a área de transferência (copiar a semente do TOTP é saída de informação que o sistema não faz); o segredo continua legível para digitar no app.
- src/components/mfa/MFASettings.tsx: erro ao ler os fatores mostra "Indisponível"/"Não foi possível carregar o status do 2FA" com "Tentar de novo", e não mais o selo "Inativo"; o botão de remover fator ganhou aria-label; fechar o cadastro (Cancelar, Esc ou clique fora) chama cancelEnroll para o fator pendente não sobrar como 'unverified'.

## Prova
- vermelho antes (componentes no commit base 338a420d1e, testes novos): `npx vitest run src/pages/__tests__/twoFactorAuth.retrySaida.test.tsx src/components/mfa/__tests__/MFAVerify.erroFoco.test.tsx src/components/mfa/__tests__/MFASettings.leituraAcessivel.test.tsx src/components/mfa/__tests__/MFAEnroll.semCopia.test.tsx` -> `Test Files 4 failed (4); Tests 8 failed (8)`
- verde depois (mesmo comando, componentes do HEAD): `Test Files 4 passed (4); Tests 8 passed (8)`
- suíte do /2fa que já existia continua verde: `Test Files 5 passed (5); Tests 10 passed (10)`
- lint do pre-commit: `baseline=5, atual=5, novas=0`.
- verificação do cartão: `zapp-verify . --rapido` -> `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`, `VERIFY: VERDE SEM BANCO`. (O banco local não foi verificado porque esta verificação pede um nome de conjunto; este cartão não toca banco — nenhuma migration, nenhuma Edge.)

## O que foi conferido nos estados da tela
- MFASettings: carregando (spinner), erro de leitura (falha + Tentar de novo, sem "Inativo") e lista com fator verificado — os três cobertos na prova.
- TwoFactorAuth: estado de erro (Tentar de novo) e estado de verificação (saída única) — cobertos na prova.

## O que NÃO fiz e por quê
- Nada de banco/Edge: o fator pendente já é resolvido pelo cancelEnroll do PH-07, apenas passei a chamá-lo (sem SQL novo).
- Nenhum arquivo fora da lista do cartão foi tocado.

Entregue: (a) saída única com signOut; (b) "Tentar de novo" no erro de assurance; (c) foco de volta e erro ligado ao campo no MFAVerify; (d) erro de leitura não vira "Inativo" + aria-label no remover; (e) cadastro sem copiar segredo; (f) fechar o cadastro chama cancelEnroll.
