Especialista: semisenior
## O que mudou e por quê
- src/components/ui/offline-indicator.tsx: o efeito de listeners passou a ter deps `[]` e o cleanup remove só os listeners; o timer do aviso "voltou" é cancelado na retrigger dentro do `handleOnline` e limpo só no desmonte num `useEffect(() => () => ...)` separado; `isOnlineRef` elimina a leitura stale de `isOnline` — o cleanup com dep `[isOnline]` cancelava o timer de 3 s a cada troca e travava `wasOffline` em true.
- src/components/ui/dialog.tsx: `DialogDescription` movido para antes do `DialogContent`; `temFilhoDescricao` detecta filho `<DialogDescription>`/Radix (inclusive aninhado); com filho presente e sem prop, o `aria-describedby` é omitido para o Radix resolver o id real — passar `undefined` explícito inibia a resolução; fallback injetado só quando não há prop nem filho.
- src/components/ui/skip-link.tsx: revertido o `MutationObserver` para o polling de 1,5 s com `clearInterval` no cleanup (comentário da base restaurado); mantido o gating (`prev` reaproveitado) para não haver setState a cada tick.
- src/components/ui/__tests__/robustez-primitivos.test.tsx: testes por ponto da recusa (vermelho antes, verde depois).

## Prova
- verde depois: `bunx vitest run src/components/ui/__tests__/robustez-primitivos.test.tsx` → `Test Files 1 passed (1); Tests 18 passed (18)`
- regressão: `bunx vitest run src/components/ui/__tests__` → `Test Files 12 passed (12); Tests 87 passed (87)`; consumidores de Dialog (`InstanceSettingsDialog.privacidade`, `KeyboardShortcutsDialog`, `ChatbotNodeDialogs.config`, `ChatbotFlowEditor.save`) → `Test Files 4 passed (4); Tests 19 passed (19)`
- typecheck: `bunx tsc --noEmit` sem erros nos arquivos do diff; sem project-ref de produção no diff.

## Pontos do revisor
- Ponto 1 (offline-indicator cancela o timer no cleanup): resolvido — src/components/ui/offline-indicator.tsx:87,120 + teste `useOfflineStatus apaga o aviso "voltou" após 3 s (sem travar em true)` — vermelho antes com o código recusado: `expected 'voltou' to be 'ok'`; verde depois: passa. Teste `useOfflineStatus desmontado antes dos 3 s não faz setState` — verifica `clearTimeout` com o id agendado e que avançar o relógio após desmontar não dispara `setState`.
- Ponto 2 (dialog sobrescreve o aria-describedby do Radix): resolvido — src/components/ui/dialog.tsx:65,96,102 + teste `diálogo com DialogDescription filho NÃO recebe fallback e mantém o vínculo do Radix` — vermelho antes com o código recusado: `Expected aria-describedby="radix-_r_e_" Received: aria-describedby="_r_f_"` (fallback injetado indevidamente); verde depois: passa, fallback ausente e `aria-describedby` igual ao id da descrição real.
- Ponto 3 (skip-link trocou polling por MutationObserver fora do escopo): resolvido por reversão — src/components/ui/skip-link.tsx:105 + testes `alvo montado DEPOIS ganha o link no próximo ciclo de 1,5 s`, `alvo removido do DOM perde o link no próximo ciclo de 1,5 s`, `intervalo sem mudança no DOM não faz setState nem re-render em laço` e `usa polling de 1,5 s com limpeza no desmonte` — vermelho antes com o `MutationObserver`: o teste de polling falha (`setInterval` nunca chamado); verde depois: passa.

## O que NÃO fiz e por quê
- Não alterei os outros primitivos do refazer 1 (avatar, sparkline, table, visually-hidden): a recusa desta rodada cita só os 3 arquivos acima; o restante do diff anterior segue intacto.
- Não adicionei `aria-describedby={undefined}` explícito quando há filho: omitir a prop é o que permite ao Radix resolver o id (comprovado no debug do teste).

## Arquivos do diff contra o HEAD recusado
- src/components/ui/__tests__/robustez-primitivos.test.tsx
- src/components/ui/dialog.tsx
- src/components/ui/offline-indicator.tsx
- src/components/ui/skip-link.tsx
