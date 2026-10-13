Especialista: iris

## O que mudou e por quê
- `src/lib/ipValidation.ts` (novo): validação única de IP/CIDR — IPv4 com octeto ≤ 255, IPv6 (8 grupos hex com `::`), prefixo coerente com a família (0..32 em IPv4, 0..128 em IPv6) e `trim` do valor. Substitui os dois regex de formato que aceitavam `999.999.999.999` e `/99`.
- `src/components/security/BlockedIPDialogs.tsx`: o botão "Bloquear" passa a usar `isValidIpOrCidr` (antes `^(\d{1,3}\.){3}\d{1,3}$`) e a gravar com `normalizeIpInput` (trim). O clique abre um `AlertDialog` de confirmação — o insert só acontece depois de "Bloquear mesmo assim" — avisando que bloquear o IP do próprio navegador/rede derruba o acesso na hora.
- `src/components/security/IPWhitelistPanel.tsx`: usa o mesmo validador (recusa octeto > 255 e prefixo fora da família), grava com trim e troca `if (!error && data)` por estado `erro` com bloco role=alert e botão "Tentar de novo" (erro não vira "Nenhum IP na whitelist").
- `src/components/security/BlockedIPsPanel.tsx`: mesmo estado de erro com "Tentar de novo" (erro não vira "Nenhum IP bloqueado").
- Testes novos: `src/lib/__tests__/ipValidation.test.ts`, `src/components/security/__tests__/IPListasErro.test.tsx`, `src/components/security/__tests__/IPListasErro.contrasteTema.test.tsx`.

## Prova
- vermelho antes (validador): `npx vitest run src/lib/__tests__/ipValidation.test.ts` → `Cannot find module '../ipValidation'` / `Test Files 1 failed (1), Tests no tests`.
- verde depois (validador): `npx vitest run src/lib/__tests__/ipValidation.test.ts` → `Test Files 1 passed (1); Tests 40 passed (40)` — cobre v4, v6, `999.999.999.999`, `/99`, `/129`, espaços nas pontas e trim.
- vermelho antes (telas): `npx vitest run src/components/security/__tests__/IPListasErro.test.tsx` → `Test Files 1 failed (1); Tests 6 failed (6)` (os painéis não mostravam erro e o diálogo inseria sem confirmação).
- verde depois (telas): `npx vitest run src/components/security/__tests__/IPListasErro.test.tsx` → `Test Files 1 passed (1); Tests 6 passed (6)` — os dois painéis mostram erro com "Tentar de novo" e o bloqueio só insere após a confirmação, com o IP aparado.
- captura claro/escuro (tema): `npx vitest run src/components/security/__tests__/IPListasErro.contrasteTema.test.tsx` → `Test Files 1 passed (1); Tests 5 passed (5)` — lê as classes reais do bloco de erro (`bg-destructive/10` + `text-[hsl(var(--destructive-text))]`), resolve nos tokens do `tokens.css` e mede a razão WCAG nos 4 temas; claro 6,02:1 e escuro 5,32:1 (>= 4,5:1). Usa o par de TEXTO do estado, não a cor de preenchimento (que dava 3,32:1 no claro).
- regressão da área: `npx vitest run src/components/security/__tests__` → `Test Files 22 passed (22); Tests 105 passed (105)`.
- aviso de movimento do fechar: o spinner novo do `AlertDialogAction` usa `motion-safe:animate-spin`.
- `zapp-verify . --rapido` (rodado pelo fechar): verde.

## O que NÃO fiz e por quê
- Detecção do IP do próprio navegador: exigiria RPC/Edge nova para devolver o IP do cliente, que hoje não existe no código (não há `get_client_ip` nem header exposto). Conforme o item 3 do cartão, deixei só o aviso genérico na confirmação (o `AlertDialog` diz que bloquear o IP do próprio navegador/rede derruba o acesso). Sem migration e sem RPC nova.
- Captura de tela em navegador: a prova claro/escuro deste cartão é o teste de contraste acima, medido nos tokens reais em claro/escuro/alto contraste; não abri navegador.
