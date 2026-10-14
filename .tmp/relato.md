Especialista: iris
## O que mudou e por quê
- src/components/auth/ProtectedRoute.tsx: novo estado `saidaLiberada` + efeito de 5000 ms (`setTimeout` → `setSaidaLiberada(true)`), e os dois botões ('Recarregar Página' e 'Sair e Entrar Novamente') só são renderizados com `saidaLiberada` — os mesmos elementos, mesmos handlers e mesmas classes de antes. Motivo: eles apareciam no primeiro quadro e o logout ficava a um clique durante a navegação normal.
- src/components/auth/ProtectedRoute.tsx: `role="status"` ganhou `aria-live="polite"` e o texto fixo 'Verificando acesso...' virou o passo corrente `passoVerificacao` ('Carregando sessão...' quando `authLoading`, 'Verificando permissões...' quando `rolesLoading`, 'Preparando aplicação...' quando só o gate MFA está em 'checking'). `aria-label="Verificando acesso"` foi mantido. Motivo: o cartão pede a etapa anunciada; não há mudança de gate, de permissão nem de redirect.
- src/components/auth/__tests__/ProtectedRoute.saida.test.tsx (novo): 3 testes que renderizam o `ProtectedRoute` REAL sob `MemoryRouter` com os hooks mockados por estado (nada de componente com a resposta pronta).

## Prova
- vermelho antes (`npx vitest run src/components/auth/__tests__/ProtectedRoute.saida.test.tsx`, sem o diff de produção): `Tests 3 failed (3)` — botões já no 1º quadro e `aria-live` recebido `null`.
- verde depois (mesmo comando, com o diff): `Test Files 1 passed (1); Tests 3 passed (3)`.
- regressão da área (`npx vitest run src/components/auth src/components/errors/__tests__/AppRoutes.errorBoundary.test.tsx`): `Test Files 7 passed (7); Tests 33 passed (33)` — MFA, acesso negado, errorBoundary e os demais testes de auth seguem passando.
- eslint no arquivo tocado (`npx eslint src/components/auth/ProtectedRoute.tsx`): `4 problems (2 errors, 2 warnings)` — os MESMOS 4 da base (`git show HEAD~1:src/components/auth/ProtectedRoute.tsx` → `82:7` e `178:9` renumerados para `103:7` e `199:9`); nenhuma ocorrência nova introduzida pelo diff.
- `zapp-verify . --rapido`: rodado pelo fechar (linha de saída em FATOS MEDIDOS PELO FECHAR).

## CRITÉRIO DE PRONTO (item → arquivo:linha + teste)
1. Sem botões piscando → `src/components/auth/ProtectedRoute.tsx:54` (`{saidaLiberada && (`) e `:92-95` (efeito com o timer de 5000 ms, `:94`); testes `ProtectedRoute.saida.test.tsx` "não oferece botão de saída no primeiro instante da verificação" e "libera ... depois de 5 s de espera".
2. Etapa anunciada → `src/components/auth/ProtectedRoute.tsx:48` (`role="status"` + `aria-live="polite"`), `:41-45` (passo derivado de `authLoading`/`rolesLoading`), `:51` (`{passoVerificacao}`); teste "mostra o passo da verificação em andamento e o anuncia (aria-live polite)".
3. `zapp-verify . --rapido` verde → saída do fechar.

## O que NÃO fiz e por quê
- NÃO FEITO: o contador de segundos decorridos que a V3 exibe no aviso não foi trazido — o O QUE FAZER 1 pede botões só depois do prazo, texto de etapa e `aria-live`; o prazo (5 s) já está no teste. Fica como sugestão de cartão novo se o dono quiser o texto com o tempo decorrido.
- Estados de erro (PD-04/PD-05) não foram tocados: este cartão é o carregamento, como o PROBLEMA indica.
- Nenhuma dependência nova; nada que exporte, baixe, copie ou imprima dado; nenhum log novo.
