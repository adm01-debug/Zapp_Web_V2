Especialista: worker (geral)

## O que mudou e por quê
- `src/components/talkx/__tests__/RuleValueInput.test.tsx`: acrescentei no `beforeEach` um `window.history.replaceState(null, '', '/')`, com o comentário do motivo. O jsdom reaproveita o MESMO `window.location` entre os casos do arquivo; o caso que abre o construtor sem publicar (X111) deixa `?view=talkx&tab=segments&mode=new` no endereço, e o `TalkXSegments` lê a rota do endereço no mount. Sem limpar, o caso seguinte ("\"em breve\": Lead score e Risco de churn...") renderizava o CONSTRUTOR direto a partir da URL e a biblioteca — com o botão "Novo segmento" — nunca aparecia, derrubando o `findByRole`. Nenhuma asserção foi afrouxada ou removida: só o estado de URL entre casos passou a começar limpo.

## Prova
- vermelho antes: `npx vitest run src/components/talkx/__tests__/RuleValueInput.test.tsx` → `Tests 1 failed | 4 passed (5)`, erro em `RuleValueInput.test.tsx:207` (`Unable to find role="button" name="Novo segmento"`, com o DOM mostrando o construtor aberto).
- verde depois: `npx vitest run src/components/talkx/__tests__/RuleValueInput.test.tsx` → `Test Files 1 passed (1); Tests 5 passed (5)`.
- outros testes talkx do mesmo diretório: `npx vitest run RuleValueInput TalkXSegments.route TalkXSegments.builder talkxSegmentsRoute` → `Test Files 4 passed (4); Tests 20 passed (20)`.

## O que NÃO fiz e por quê
- Não toquei em `TalkXSegments.tsx` nem em `talkxSegmentsRoute.ts`: ler a rota do endereço no mount é o comportamento correto (link direto/F5 provado em `TalkXSegments.route.test.tsx`); o defeito era a URL suja vazando entre casos de teste.
