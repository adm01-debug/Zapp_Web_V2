Especialista: iris
## Retomada (motivo da recusa: conflito com a ponta)
- Branch recriada do dia atual (`dia/2026-10-13`) via `hermes-tarefa-iniciar`; sem conflito: a correção de produção (`aria-label` + `aria-pressed` no botão olho, `IntegrationKeysSection.tsx:138-139`) e o teste `axe(botaoOlho)` sem regras desligadas já estão na base (via 905d5e0a/e50b47ae/9c47e5e8). Por isso NÃO fiz `cherry-pick` do 925914bb3: ele regrediria o teste para `axe(container)` com regras desligadas.
- Único ajuste deste cartão, no teste ao lado (arquivo esperado pelo cartão): 3 ocorrências de `name` do botão olho ancoradas (`/.../i` → `/^...$/i`, mantendo o `i`), cobrindo "Mostrar" e "Ocultar" — sem isso o teste aceita prefixo/sufixo no nome acessível e o critério 1 ("nome alterna 'Mostrar chave <nome>'/'Ocultar chave <nome>'") não fica literalmente provado. Produção não mexida.
## Prova
- verde depois: `bun run vitest run src/components/settings/__tests__/IntegrationKeysSection.sem-consumidor.test.tsx` → `Test Files 1 passed (1); Tests 6 passed (6)`
- vermelho antes (mutação temporária na produção, desfeita depois): `aria-label` com prefixo/sufixo (`Ver Mostrar chave ... agora`) → `Test Files 1 failed (1); Tests 2 failed | 4 passed (6)` (caem o teste de nome e o do axe); `node -e` na mesma string: regex antiga sem âncora casa `true`, nova com âncora casa `false`
- sem regressão ao lado: `SettingsView.test.tsx` → `Test Files 1 passed (1); Tests 9 passed (9)` (não referencia o olho)
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (288s)` (db_guard OK, tipos OK, lint OK, migrations OK; banco_local AVISO sem conjunto — sem migration no diff)
- `jev-juiz pronto .tmp/relato.md` → "nada a apontar no diff (2 arquivos) nem no relato. Pode fechar."
## Caminhos do mesmo defeito (git grep por Eye/EyeOff em button; corrijo só os do cartão)
- Este cartão (corrigido/nomeado): `IntegrationKeysSection.tsx:138` (`aria-label` + `aria-pressed`).
- Já nomeados (OK): `auth/PasswordInput.tsx:34`, `catalog/WhatsAppTemplatesManager.tsx:112`.
- Nome por texto visível (OK): `CatalogProductCard.tsx:504`, `inbox/WhisperMode.tsx:512`, `whatsapp-flows/WhatsAppFlowsBuilder.tsx:222`, `talkx/TalkXOverview.tsx:447`, `talkx/tracking/TalkXCampaignActionsCard.tsx:84`.
- Mesmo defeito em outro módulo (NÃO corrigidos; viraram comentário no cartão): `auth/ReauthDialog.tsx:98-104`, `pages/ResetPassword.tsx:~195-201`, `queues/QueuesComparisonDashboard.tsx:273-281`.
## O que NÃO fiz e por quê
- Não trouxe o commit 925914bb3 por `cherry-pick` (motivo acima: regrediria o teste do axe). Não corrigi os 3 arquivos de outros módulos (fora dos arquivos esperados; RECUSA CERTA d).
## Arquivos (`git diff --name-only BASE...HEAD`, colado do comando)
- .tmp/relato.md
- src/components/settings/__tests__/IntegrationKeysSection.sem-consumidor.test.tsx