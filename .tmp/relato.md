Especialista: iris

## O que mudou e por quê
- `src/components/auth/ReauthDialog.tsx`: o `Dialog` do Radix agora recebe um
  `handleOpenChange` local que, quando `open` vira `false`, limpa `password` e
  `error` antes de repassar para o pai. O `onOpenChange={() => cancelReauth()}`
  do painel não passava pelo `handleCancel` do diálogo, então Esc e clique fora
  deixavam o rascunho de senha no state e ao reabrir o campo vinha preenchido.
- Mesmo arquivo: `role="alert"` no parágrafo de erro (o motivo vindo do PH-03 é
  anunciado), `aria-label`/`aria-pressed` no botão de mostrar senha e
  `autoComplete="current-password"` no campo, conforme o "O QUE FAZER" do cartão.
- `src/components/auth/__tests__/ReauthDialog.fechar.test.tsx` (novo): prova Esc
  limpa senha e erro (reabre vazio), o erro é anunciado como `alert`, o olho tem
  rótulo/estado e o campo declara o `autoComplete`.

## Prova
- vermelho antes: `npx vitest run src/components/auth/__tests__/ReauthDialog.fechar.test.tsx`
  → `Tests 5 failed (5)` (olho sem `aria-label`, campo sem `autoComplete`, senha/erro sobrevivendo ao Esc).
- verde depois: `npx vitest run src/components/auth/__tests__/ReauthDialog.fechar.test.tsx src/components/auth/__tests__/ReauthDialog.motivo.test.tsx src/components/security/__tests__/SecuritySettingsPanel.medicao.test.tsx`
  → `Test Files 3 passed (3); Tests 12 passed (12)`.
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard, tipos, lint, migrations OK; o lint ratchet no commit marcou `novas=0`).

## FAIXA DO PAI
FAIXA DO PAI: commit `04a5361338` (fix do motivo da falha) do cartão `t_e4f28cd1` — não é deste cartão; trazido por cherry-pick porque o pai ainda não estava integrado. Os arquivos dessa faixa são `src/hooks/auth/useReauthentication.ts`, `src/hooks/__tests__/useReauthentication.test.tsx`, `src/components/auth/ReauthDialog.tsx` (base que eu editei) e `src/components/auth/__tests__/ReauthDialog.motivo.test.tsx`; nenhum deles foi alterado por mim além do `ReauthDialog.tsx`, que o cartão lista.

## O que NÃO fiz e por quê
- Não usei `useEffect` para limpar quando `open` vira `false`, embora o cartão
  sugira "(efeito)": o lint do projeto (`react-hooks/set-state-in-effect`, com
  ratchet baseline=0) reprova `setState` síncrono em efeito e a verificação
  ficaria vermelha. O `handleOpenChange` cobre exatamente os caminhos que o
  efeito cobriria (Esc, clique fora, botão X) e é o mesmo padrão já usado no
  repositório (`CatalogFavoritesTab`, `EmailChatThread`, `MobileDrawerMenu`).
  O fechamento pelo sucesso já zerava a senha no `handleConfirm`; segue igual.
- Não toquei em `SecuritySettingsPanel.tsx`: o `onOpenChange={() => cancelReauth()}`
  dele está correto (fecha e limpa o pendingAction); o defeito era só o state
  interno do diálogo, resolvido na origem.
