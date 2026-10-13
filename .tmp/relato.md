Especialista: worker (geral)

## Causa

FLAKE DE CARGA, não loop real. O caso "caminho do De" (linha 314) varre `MAX_PAGES_TO_LOAD_ALL`
(500) páginas e re-renderiza o `FilesTab` ~o mesmo número de vezes: trabalho determinístico, medido
no relógio de parede. O componente PARA no teto — a falha é só `Error: Test timed out in 15000ms`,
sem nenhuma asserção de contagem quebrada. Sob a carga da suíte completa os 500 renders passam dos
15 s do `testTimeout` global e o caso reprova por LENTIDÃO.

## O que mudou e por quê

- `src/components/inbox/tabs/__tests__/FilesTab.period.integration.test.tsx` (único arquivo do
  diff): teto próprio nos dois casos que varrem muitas páginas — `{ timeout: 30_000 }` em
  "tres paginas de 60" e `{ timeout: 60_000 }` em "caminho do De". Os dois re-renderizam o
  componente por página varrida e os dois reprovaram sob carga (ver Prova). As asserções de
  contagem (`expect(fetchNextPage).toHaveBeenCalledTimes(MAX_PAGES_TO_LOAD_ALL)`) ficaram IGUAIS.
- Comentário no `describe` documentando o motivo e os tempos medidos.

## Prova

Comando (o mesmo do critério de pronto):
`npx vitest run src/components/inbox/tabs/__tests__/FilesTab.period.integration.test.tsx`

- Verde isolado, 3 execuções seguidas: linha de resultado, nas 3 —
  `Test Files 1 passed (1); Tests 9 passed | 1 todo (10)`.
  Tempos: "caminho do De" 5,8–7,6 s; "tres paginas" 2,7–3,8 s; arquivo inteiro 11,4–20,6 s.
- Vermelho sob carga, antes do ajuste, 12 processos em paralelo do arquivo com `-t 'caminho do'`:
  12/12 com `→ Test timed out in 15000ms`, o teste levando 17,4–22,4 s. Nenhuma asserção quebrada.
- Vermelho sob carga, antes do ajuste, 10 processos em paralelo do arquivo inteiro: 10/10 falharam
  no "caminho do De" e em 1 dos 10 o "tres paginas de 60" também estourou — por isso o teto foi
  dado aos dois casos.
- Verde sob carga, depois do ajuste, 12 processos em paralelo do arquivo inteiro (mesma carga do
  vermelho): 12/12 com `Test Files 1 passed (1); Tests 9 passed | 1 todo (10)`.
- Evidência do cartão conferida: `/home/joaquim_ataides/.local/state/zapp-verify/ef03bcc8d522/testes.log`
  linha 16060 = `FAIL … > caminho do "De": …` + `Error: Test timed out in 15000ms` (linha 314).

Só banco local da tarefa e mocks do próprio teste; nada de produção (REGRA R1).

## Diff × asserções

`git diff … | grep -E '^-\s*(expect|it\(|test\(|describe\('` devolve 2 linhas: os dois
`it('…', async () => {` que ganharam `{ timeout: N }`, ambos presentes no lado `+` com o mesmo nome
e as mesmas asserções. Zero asserção removida ou enfraquecida.

## Concluí

A base dia/2026-10-12 volta a passar neste arquivo: isolado 3x e sob a mesma carga que a reprovava.
Não alterei `FilesTab.tsx` porque a paginação já para no teto.
