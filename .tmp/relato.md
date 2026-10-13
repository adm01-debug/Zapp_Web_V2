Especialista: hugo

## O que mudou e por quê
- src/hooks/auth/useReauthentication.ts: `confirmReauth` deixou de devolver `boolean` e passa a devolver
  `ReauthOutcome` = `{ ok, motivo, mensagem }`, com o motivo classificado em `senha_incorreta`,
  `conta_bloqueada`, `indisponivel` e `rede`. `reauthenticate` agora também classifica o motivo em
  `ReauthResult.motivo`. A falha do callback (ação) deixou de retornar `false`: a reautenticação já
  ocorreu, então o diálogo fecha com `ok: true` e o erro da ação vira um único toast — nunca mais
  'Senha incorreta' no campo. Fonte única das mensagens pt-BR no hook (`MENSAGENS`), sem toast
  duplicado na falha de reautenticação (o campo do diálogo mostra a mensagem).
- src/components/auth/ReauthDialog.tsx: consumidor do contrato mudado (o cartão cita o
  `handleConfirm` que gravava 'Senha incorreta' fixo). `onConfirm` passa a ser
  `(password) => Promise<ReauthOutcome>` e o campo mostra `outcome.mensagem` (só cai no fallback
  'Senha incorreta' se a mensagem vier vazia). Sem essa atualização o contrato ficaria quebrado de um
  lado (TS) e o objeto seria sempre truthy, reintroduzindo o bug.
- src/hooks/__tests__/useReauthentication.test.tsx: cobrem os 4 motivos (`senha_incorreta`,
  `conta_bloqueada`, `indisponivel`, `rede`), o sucesso e a falha da AÇÃO (ok + toast único).
- src/components/auth/__tests__/ReauthDialog.motivo.test.tsx: prova que o campo do diálogo mostra a
  mensagem do bloqueio/indisponibilidade, limpa no sucesso e só mostra 'Senha incorreta' quando é isso.

## Prova
- vermelho antes (hook base): `npx vitest run src/hooks/__tests__/useReauthentication.test.tsx` →
  `Test Files 1 failed (1); Tests 8 failed | 6 passed (14)`
- vermelho antes (diálogo base): `npx vitest run src/components/auth/__tests__/ReauthDialog.motivo.test.tsx`
  → `Test Files 1 failed (1); Tests 3 failed | 1 passed (4)`
- verde depois: `npx vitest run src/hooks/__tests__/useReauthentication.test.tsx src/components/auth/__tests__/ReauthDialog.motivo.test.tsx`
  → `Test Files 2 passed (2); Tests 18 passed (18)`
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (OK db_guard/tipos/lint/migrations)

## O que NÃO fiz e por quê
- ReauthDialog.tsx não está na lista de arquivos do cartão: toquei só o mínimo (tipo da prop e uma
  linha do `handleConfirm`) porque o cartão manda mudar `confirmReauth` para `{ok, motivo}` e o
  diálogo é o único consumidor; sem isso o cartão não compila nem passa. Nada mais foi alterado ali.
- Não mexi em SecuritySettingsPanel: ele só repassa `confirmReauth` como `onConfirm`, sem tratar o retorno.
- Sem dependência nova, sem migration, sem export/import de dados.
