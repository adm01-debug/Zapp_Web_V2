Especialista: worker (hooks) (area-front-hooks)

# RD-005 — Hook de colunas pela largura do contêiner

## O que mudou e por quê
- `src/hooks/contacts/useContainerColumns.ts` (novo): mede a largura real do contêiner com `ResizeObserver` (cleanup no unmount, uma medição por evento — sem rAF em laço) e traduz a largura em colunas pela regra do design: `>= 1200` usa a preferência do usuário (2/3/4), `>= 900` no máximo 3, `>= 560` = 2, abaixo de 560 = 1. Devolve `{ columns, width }`. A medida sai em `useLayoutEffect`, antes do primeiro paint. A preferência do usuário é persistida em `localStorage` dentro de `try/catch` (`storeColumnsPreference`) e lida por `readStoredColumnsPreference`; o acesso pode lançar e o hook funciona igual sem armazenamento.
- `src/hooks/contacts/__tests__/useContainerColumns.test.ts` (novo): prova a regra nos 4 limites e a ausência de `localStorage`.

## Prova
- vermelho antes: `npx vitest run src/hooks/contacts/__tests__/useContainerColumns.test.ts` → `Failed to resolve import "@/hooks/contacts/useContainerColumns" ... Does the file exist?` / `Test Files 1 failed (1); Tests no tests` (o arquivo do hook ainda não existia).
- verde depois: `npx vitest run src/hooks/contacts/__tests__/useContainerColumns.test.ts` → `Test Files 1 passed (1); Tests 13 passed (13)`.

## Cobertura do critério de pronto (4 limites + localStorage indisponível)
- Fronteiras: 1200/1199 (preferência × no máximo 3), 900/899 (3 × 2), 560/559 (2 × 1), e 0/NaN/negativo (1).
- `ResizeObserver` simulado: contêiner 1280 → 4; redimensiona para 1000 → 3, 640 → 2, 480 → 1; unmount chama `disconnect()`.
- Sem elemento medido ainda: devolve `width: null` e a preferência do usuário.
- `localStorage` com o acesso lançando (`DOMException/SecurityError`): o hook mede e calcula normalmente, `readStoredColumnsPreference()` devolve `null` e `storeColumnsPreference` não lança.

## Canais e bordas conferidos (afinar-hooks)
- Medida inicial e eventos do `ResizeObserver` passam pela MESMA função `resolveContainerColumns` — a regra vale nos dois canais.
- Valor salvo inválido (`'nove'`, `'7'`) é ignorado na leitura (nunca vira layout).
- Sem `requestAnimationFrame`, sem timer e sem listener global; o observer é desligado no unmount.

## O que NÃO fiz e por quê
- Não liguei o hook em nenhuma tela: o cartão lista só os dois arquivos acima; a fiação é de outro item do plano.
- Nenhum arquivo fora dos dois citados no cartão entrou no diff (`git diff --stat` = só os dois).
