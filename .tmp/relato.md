Especialista: worker (geral)

## O que mudou e por quê

Diagnóstico: é FLAKE DE CARGA, não loop real. O teste "caminho do De" (linha 314) varre
`MAX_PAGES_TO_LOAD_ALL` (500) páginas e, para isso, re-renderiza o `FilesTab` ~o mesmo número de
vezes — trabalho determinístico (sem rede, sem relógio), mas medido no relógio de parede. O
componente PARA no teto (não houve nenhuma asserção de contagem quebrada; a única falha é
`Error: Test timed out in 15000ms`). Sob a carga da suíte completa os 500 renders passam dos 15 s
do `testTimeout` global e o caso reprova por LENTIDÃO.

- `src/components/inbox/tabs/__tests__/FilesTab.period.integration.test.tsx` (único arquivo do
  diff): dei teto próprio aos DOIS casos que varrem muitas páginas — `{ timeout: 30_000 }` em
  "tres paginas de 60" e `{ timeout: 60_000 }` em "caminho do De" — porque ambos re-renderizam o
  componente por página varrida e os dois reprovaram sob carga (ver Prova). As asserções de
  contagem (`expect(fetchNextPage).toHaveBeenCalledTimes(MAX_PAGES_TO_LOAD_ALL)`) continuam
  IGUAIS: o teto só cobre o orçamento de relógio de 500 renders legítimos, nunca afrouxa a
  asserção — um loop de verdade ainda estoura o timeout.
- Acrescentei um comentário no `describe` documentando o motivo e os tempos medidos.

## Prova

Ambiente: máquina de 24 núcleos, load average ~43 já em repouso (vários agentes).

- verde isolado (3 execuções seguidas, `npx vitest run src/components/inbox/tabs/__tests__/FilesTab.period.integration.test.tsx`):
  `Test Files 1 passed (1); Tests 9 passed | 1 todo (10)` nas 3; "caminho do De" entre 5,8 s e
  7,6 s; "tres paginas" entre 2,7 s e 3,8 s; o arquivo todo entre 11,4 s e 20,6 s.
- vermelho sob carga (antes do ajuste, 12 processos em paralelo do MESMO arquivo com `-t 'caminho do'`):
  12/12 com `→ Test timed out in 15000ms`; o teste levou 17,4–22,4 s. Nenhuma linha de asserção
  quebrada, só timeout.
- vermelho sob carga (antes do ajuste, 10 processos em paralelo do arquivo inteiro):
  10/10 falharam no "caminho do De"; em 1 dos 10 o "tres paginas de 60" também estourou — é o
  motivo de eu ter dado teto aos dois casos.
- verde sob carga (depois do ajuste, 12 processos em paralelo do arquivo inteiro, mesma carga do
  vermelho): `12×` `Test Files 1 passed (1); Tests 9 passed | 1 todo (10)`.
- evidência do cartão conferida: `/home/joaquim_ataides/.local/state/zapp-verify/ef03bcc8d522/testes.log`
  linha 16060 = `FAIL … > caminho do "De": …` + `Error: Test timed out in 15000ms` (linha 314) —
  exatamente o caso e o modo de falha medidos aqui.

Nada de produção: só o banco local da tarefa e os mocks do próprio teste (REGRA R1).

## Sobre a regra "não afrouxar teste"

O diff `grep '^-\s*(expect|it(|test(|describe('` acusa 2 linhas removidas — são os dois
`it('…', async () => {` que ganharam o parâmetro `{ timeout: N }`, e ambos reaparecem no lado `+`
com o mesmo nome e a mesma asserção. Nenhuma asserção foi removida ou enfraquecida.

## O que NÃO fiz e por quê

- Não toquei em `FilesTab.tsx`: a paginação do componente já para no teto; não há loop a corrigir
  (o vermelho é de tempo, não de comportamento).
- Não reduzi as 500 páginas do caso: o teto é o objeto do teste; cortá-lo enfraqueceria a prova.
