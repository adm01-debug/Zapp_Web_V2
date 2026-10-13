Especialista: worker (design) (design-system-zapp) — rota designer (o corpo original do cartão trazia "iris"; o portão de entrada encaminhou ao designer).

## O que mudou e por quê
- src/components/ui/VolumeDial.tsx: em `porPonteiro`, `anguloAnterior` só é gravado quando a amostra é ACEITA. Amostra recusada (travessia do vão inferior OU ângulo dentro do vão, valor nulo) retorna sem tocar a referência, então o ângulo congelado segue comparado com a ponta por onde o ponteiro saiu do arco e o valor fica PRESO nessa ponta até o ponteiro voltar ao mesmo lado. Antes a referência era gravada mesmo recusando, e o salto 100→0 / 0→100 ficava apenas adiado em uma amostra.
- src/components/ui/__tests__/VolumeDial.test.tsx: dois testes novos — arrasto 45°→90°→150°→160° esperando 100 em TODAS as amostras; simétrico 135°→90°→30°→20° esperando 0 em TODAS as amostras.

## Prova
- vermelho antes: `npx vitest run src/components/ui/__tests__/VolumeDial.test.tsx` → `Tests  2 failed | 19 passed (21)`, com `Received: aria-valuenow="9"` e `Received: aria-valuenow="91"`.
- verde depois: `npx vitest run src/components/ui/__tests__/VolumeDial.test.tsx` → `Test Files  1 passed (1); Tests  21 passed (21)`.

## Pontos do revisor (refazer 2)
- Ponto 1: `porPonteiro` não grava mais `anguloAnterior` quando recusa a amostra. O teste 45°→90°→150°→160° espera 100 em todas as amostras e o simétrico 135°→90°→30°→20° espera 0; ambos falhavam na base (9 e 91) e passam com a correção.
- Pontos 2 a 5: mantidos sem alteração (já resolvidos na rodada anterior).

## O que NÃO fiz e por quê
- Nada fora dos dois arquivos do cartão: sem migration, sem Edge Function, sem dependência nova. A lógica de volume (hooks/stores) não foi tocada — só a apresentação.
