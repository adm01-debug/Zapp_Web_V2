Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/admin/AdminView.tsx:34-41 — constantes LIMITE_CHATS_MIN=1/MAX=50/PADRAO=5 e normalizarLimiteChats(), que devolve um inteiro entre 1 e 50 (NaN/Infinity/negativo/0 → piso 1; acima de 50 → 50; vazio → 5). Antes, `Number.parseInt(e.target.value)` guardava NaN quando o campo era apagado e o NaN era enviado a handleSaveUser → profiles.max_chats.
- src/components/admin/AdminView.tsx:65 — estado `limiteChatsTexto` (texto do campo enquanto se digita), para o campo poder ficar vazio sem virar NaN no estado.
- src/components/admin/AdminView.tsx:85-89 — `abrirEdicaoUsuario` preenche o rascunho com `user.max_chats ?? 5` ao abrir o diálogo (antes o valor vinha de `editingUser.max_chats || 5` no JSX).
- src/components/admin/AdminView.tsx:203-222 — o Input "Limite de Chats" valida no onChange (campo vazio não grava; número válido é gravado já limitado a 1–50) e no onBlur (mostra o valor normalizado).
- src/components/admin/AdminView.tsx:76-81 — onSaveUser normaliza de novo antes de chamar handleSaveUser: o valor enviado é `{ ...editingUser, max_chats: normalizarLimiteChats(...) }`, nunca NaN.
- src/components/admin/__tests__/AdminView.limiteChats.test.tsx:1-100 (novo) — renderiza o AdminView REAL (Table e diálogo reais; só o hook de dados é mockado) e captura o que é enviado a handleSaveUser.

## Prova
- vermelho antes (mesmo teste, código antigo): `npx vitest run src/components/admin/__tests__/AdminView.limiteChats.test.tsx` → `Test Files 1 failed (1); Tests 3 failed (3)`, com `AssertionError: expected '5' to be '1'` (campo "0" não era limitado) e o campo "999" não virava 50.
- verde depois: `npx vitest run src/components/admin/__tests__/AdminView.limiteChats.test.tsx` → `Test Files 1 passed (1); Tests 3 passed (3)`.
- regressão dos testes vizinhos de AdminView: `npx vitest run src/components/admin/__tests__/AdminView.a11y.test.tsx src/components/admin/__tests__/AdminView.servicosGoogle.test.tsx src/components/admin/__tests__/AdminView.section-error-boundary.test.tsx` → `Test Files 3 passed (3); Tests 9 passed (9)`.
- commit `a2acf35aa4`; lint ratchet do pre-commit: baseline=0, atual=0, novas=0.

## Critério de pronto
- limite de chats 1–50 validado no onChange e no envio: AdminView.tsx:209-220 (onChange/onBlur) e AdminView.tsx:78-80 (onSaveUser) — provado pelos 3 testes (999→50, 0→1, vazio→5), que conferem tanto o que aparece no campo quanto o valor recebido por handleSaveUser.
- sem NaN em max_chats: AdminView.tsx:38-41 + teste `campo vazio não grava NaN: normaliza para 5 antes de salvar` (src/components/admin/__tests__/AdminView.limiteChats.test.tsx:79). O caso vazio é o que gerava NaN antes (vermelho acima).
- prova é teste de componente, não documento: o teste monta o AdminView real e clica em Editar Ana Silva → Salvar.

## O que NÃO fiz e por quê
- Não mexi em useAdminData.ts nem no banco: a coluna profiles.max_chats e o update são do worker (sql)/hook; aqui a correção é só a validação da tela (o valor que sai da tela nunca é inválido).
- Os limites min=1/max=50 já existiam como atributos HTML; mantive os mesmos valores e passei a usá-los também como constantes na normalização.
